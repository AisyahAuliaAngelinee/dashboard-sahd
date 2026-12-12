begin;
alter table public.civilian_consultations drop constraint civilian_consultations_specialty_check;
alter table public.civilian_consultations add constraint civilian_consultations_specialty_check check(specialty in ('General Practitioner','Anesthesiology','Psychiatry','Neurosurgery','Traumatology','Forensic Medicine'));
alter table public.civilian_consultations add column guest_token_hash text unique, add column guest_expires_at timestamptz, add column guest_read_at timestamptz not null default now();
create table public.consultation_messages (
 id uuid primary key default gen_random_uuid(),
 consultation_id uuid not null references public.civilian_consultations(id) on delete cascade,
 sender_kind text not null check(sender_kind in ('civilian','doctor')),
 sender_id uuid references public.profiles(id),
 body text not null check(length(trim(body)) between 1 and 2000),
 created_at timestamptz not null default now(),
 check((sender_kind='civilian' and sender_id is null) or (sender_kind='doctor' and sender_id is not null))
);
create index consultation_messages_order on public.consultation_messages(consultation_id,created_at,id);
alter table public.consultation_messages enable row level security;
revoke all on public.consultation_messages from public,anon,authenticated;
grant select on public.consultation_messages to authenticated;
drop policy civilian_consultation_read on public.civilian_consultations;
create policy civilian_consultation_read on public.civilian_consultations for select to authenticated using(public.is_active_member() and exists(select 1 from public.civilian_consultation_recipients r where r.consultation_id=civilian_consultations.id and r.recipient_id=auth.uid()));
create policy consultation_messages_read on public.consultation_messages for select to authenticated using(public.is_active_member() and exists(select 1 from public.civilian_consultation_recipients r where r.consultation_id=consultation_messages.consultation_id and r.recipient_id=auth.uid()));
-- Token hashes are never readable by portal users, including the assigned doctor.
revoke select on public.civilian_consultations from authenticated;
grant select(id,name,specialty,appointment_date,appointment_time,discord_id,complaint,created_at) on public.civilian_consultations to authenticated;
-- Reinforce isolation even if another permissive notification policy is added later.
create policy own_notifications_only on public.notifications as restrictive for all to authenticated using(recipient_id=auth.uid()) with check(recipient_id=auth.uid());
create function public.available_consultation_doctors() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'specialties',s.items) order by p.display_name,p.id),'[]'::jsonb)
 from public.profiles p cross join lateral (select array_agg(x order by x) items from unnest(string_to_array(p.job_title,', ')) x where x=any(array['General Practitioner','Anesthesiology','Psychiatry','Neurosurgery','Traumatology','Forensic Medicine'])) s
 where p.is_active and p.division='Medical Service' and cardinality(s.items)>0
$$;
create or replace function public.available_consultation_specialties() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(s order by s),'[]'::jsonb) from unnest(array['General Practitioner','Anesthesiology','Psychiatry','Neurosurgery','Traumatology','Forensic Medicine']) s where exists(select 1 from public.profiles p where p.is_active and p.division='Medical Service' and s=any(string_to_array(p.job_title,', ')))
$$;
create function public.create_civilian_conversation(input jsonb,request_fingerprint text,token_hash text) returns uuid language plpgsql security definer set search_path='' as $$
declare request_id uuid; doctor uuid; n integer; bucket_key text; scheduled timestamptz;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 if request_fingerprint is null or request_fingerprint !~ '^[0-9a-f]{64}$' or token_hash is null or token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid request';end if;
 if jsonb_typeof(input) is distinct from 'object' or not(input ?& array['name','specialty','doctorId','date','time','discordId','complaint']) then raise exception 'Invalid request';end if;
 if exists(select 1 from unnest(array['name','specialty','doctorId','date','time','discordId','complaint']) k where jsonb_typeof(input->k) is distinct from 'string') then raise exception 'Invalid request';end if;
 if input->>'date' !~ '^\d{4}-\d{2}-\d{2}$' or input->>'time' !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'Invalid schedule';end if;
 scheduled:=((input->>'date')::date+(input->>'time')::time) at time zone 'Asia/Jakarta';
 if scheduled<=now() or scheduled>now()+interval '366 days' then raise exception 'Invalid schedule';end if;
 select p.id into doctor from public.profiles p where p.id=(input->>'doctorId')::uuid and p.is_active and p.division='Medical Service' and (input->>'specialty')=any(string_to_array(p.job_title,', '));
 if doctor is null then raise exception 'Specialty unavailable';end if;
 foreach bucket_key in array array['ip:'||request_fingerprint,'discord:'||md5(input->>'discordId')] loop
  insert into public.civilian_consultation_limits as limits(bucket,window_start,request_count) values(bucket_key,now(),1)
  on conflict(bucket) do update set window_start=case when limits.window_start<now()-interval '1 hour' then now() else limits.window_start end,request_count=case when limits.window_start<now()-interval '1 hour' then 1 else limits.request_count+1 end returning request_count into n;
  if n>3 then raise exception 'Rate limit exceeded';end if;
 end loop;
 delete from public.civilian_consultation_limits where window_start<now()-interval '1 day';
 insert into public.civilian_consultations(name,specialty,appointment_date,appointment_time,discord_id,complaint,guest_token_hash,guest_expires_at)
 values(trim(input->>'name'),input->>'specialty',(input->>'date')::date,(input->>'time')::time,trim(input->>'discordId'),trim(input->>'complaint'),token_hash,now()+interval '30 days') returning id into request_id;
 insert into public.civilian_consultation_recipients values(request_id,doctor);
 insert into public.notifications(recipient_id,title,body,type,is_mentioned,target_path) values(doctor,'Konsultasi civilian baru',trim(input->>'name')||' · '||(input->>'specialty')||' · '||(input->>'date')||' '||(input->>'time')||' WIB','appointment',true,'/consultations/'||request_id::text);
 return request_id;
end;$$;
-- The old fan-out entry point must not remain callable.
revoke all on function public.submit_civilian_consultation(jsonb,text) from service_role;
create function public.read_civilian_conversation(token_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.civilian_consultations; result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 select * into c from public.civilian_consultations where guest_token_hash=token_hash and guest_expires_at>now();
 if not found then raise exception 'Conversation unavailable';end if;
 select jsonb_build_object('id',c.id,'name',c.name,'specialty',c.specialty,'date',c.appointment_date,'time',c.appointment_time,'complaint',c.complaint,'expiresAt',c.guest_expires_at,
 'doctors',coalesce((select jsonb_agg(p.display_name) from public.civilian_consultation_recipients r join public.profiles p on p.id=r.recipient_id where r.consultation_id=c.id),'[]'::jsonb),
 'unread', (select count(*) from public.consultation_messages m where m.consultation_id=c.id and m.sender_kind='doctor' and m.created_at>c.guest_read_at),
 'messages',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'body',m.body,'sender',m.sender_kind,'createdAt',m.created_at) order by m.created_at,m.id) from (select * from public.consultation_messages where consultation_id=c.id order by created_at desc,id desc limit 500) m),'[]'::jsonb)) into result;
 return result;
end;$$;
create function public.mark_civilian_conversation_read(token_hash text,seen_at timestamptz) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 update public.civilian_consultations set guest_read_at=greatest(guest_read_at,least(seen_at,now())) where guest_token_hash=token_hash and guest_expires_at>now();
end;$$;
create function public.send_consultation_message(conversation_id uuid,message_body text,guest_hash text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare kind text; author uuid; result uuid; c public.civilian_consultations; total integer;
begin
 select * into c from public.civilian_consultations where id=conversation_id;
 if not found or c.guest_expires_at is null or c.guest_expires_at<=now() then raise exception 'Conversation unavailable';end if;
 if auth.role()='service_role' then
  if guest_hash is null or c.guest_token_hash is distinct from guest_hash then raise exception 'Forbidden';end if;
  kind:='civilian';author:=null;
 else
  if not public.is_active_member() or not exists(select 1 from public.civilian_consultation_recipients r where r.consultation_id=c.id and r.recipient_id=auth.uid()) then raise exception 'Forbidden';end if;
  kind:='doctor';author:=auth.uid();
 end if;
 if message_body is null or length(trim(message_body)) not between 1 and 2000 then raise exception 'Invalid message';end if;
 perform pg_advisory_xact_lock(hashtextextended(c.id::text||kind,0));
 select count(*) into total from public.consultation_messages where consultation_id=c.id and sender_kind=kind and created_at>now()-interval '1 minute';
 if total>=20 then raise exception 'Rate limit exceeded';end if;
 insert into public.consultation_messages(consultation_id,sender_kind,sender_id,body) values(c.id,kind,author,trim(message_body)) returning id into result;
 if kind='civilian' then
  insert into public.notifications(recipient_id,title,body,type,is_mentioned,target_path) select r.recipient_id,'Pesan konsultasi baru',c.name||' mengirim pesan.','appointment',true,'/consultations/'||c.id::text from public.civilian_consultation_recipients r join public.profiles p on p.id=r.recipient_id where r.consultation_id=c.id and p.is_active;
 end if;
 return result;
end;$$;
revoke all on function public.available_consultation_doctors(),public.create_civilian_conversation(jsonb,text,text),public.read_civilian_conversation(text),public.mark_civilian_conversation_read(text,timestamptz),public.send_consultation_message(uuid,text,text) from public,anon,authenticated;
grant execute on function public.available_consultation_doctors(),public.create_civilian_conversation(jsonb,text,text),public.read_civilian_conversation(text),public.mark_civilian_conversation_read(text,timestamptz),public.send_consultation_message(uuid,text,text) to service_role;
grant execute on function public.send_consultation_message(uuid,text,text) to authenticated;
commit;
