-- Apply after 039. Open conversations no longer expire at their appointment.
begin;
alter table public.civilian_consultations
 add column completed_at timestamptz,
 add column completed_by uuid references public.profiles(id) on delete set null,
 add column history_delete_at timestamptz,
 add column history_deleted_at timestamptz,
 add constraint consultation_completion_dates check(
  (completed_at is null and history_delete_at is null and history_deleted_at is null)
  or (completed_at is not null and history_delete_at is not null and history_delete_at=completed_at+interval '72 hours')
 );
grant select(completed_at,completed_by,history_delete_at,history_deleted_at) on public.civilian_consultations to authenticated;
create index consultation_history_expiry on public.civilian_consultations(history_delete_at) where completed_at is not null and history_deleted_at is null;
update public.civilian_consultations set guest_expires_at=null where guest_token_hash is not null;

create function public.complete_civilian_consultation(conversation_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c public.civilian_consultations; completed timestamptz;
begin
 if auth.role() is distinct from 'authenticated' or not public.is_active_member() or not exists(
  select 1 from public.civilian_consultation_recipients where consultation_id=conversation_id and recipient_id=auth.uid()
 ) then raise exception 'Forbidden';end if;
 select * into c from public.civilian_consultations where id=conversation_id for update;
 if not found then raise exception 'Conversation unavailable';end if;
 if c.completed_at is null then
  completed:=clock_timestamp();
  update public.civilian_consultations set completed_at=completed,completed_by=auth.uid(),history_delete_at=completed+interval '72 hours',guest_expires_at=completed+interval '72 hours' where id=c.id returning * into c;
 end if;
 return jsonb_build_object('status','completed','completedAt',c.completed_at,'historyDeleteAt',c.history_delete_at);
end;$$;
revoke all on function public.complete_civilian_consultation(uuid) from public,anon,service_role;
grant execute on function public.complete_civilian_consultation(uuid) to authenticated;

create or replace function public.create_civilian_conversation(input jsonb,request_fingerprint text,token_hash text) returns uuid language plpgsql security definer set search_path='' as $$
declare request_id uuid; recipients uuid[]; n integer; bucket_key text; scheduled timestamptz;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 if request_fingerprint is null or request_fingerprint !~ '^[0-9a-f]{64}$' or token_hash is null or token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid request';end if;
 if jsonb_typeof(input) is distinct from 'object' or not(input ?& array['name','specialty','date','time','discordUsername','complaint']) then raise exception 'Invalid request';end if;
 if exists(select 1 from unnest(array['name','specialty','date','time','discordUsername','complaint']) k where jsonb_typeof(input->k) is distinct from 'string') then raise exception 'Invalid request';end if;
 if trim(input->>'discordUsername') !~ '^[a-z0-9_.]{2,32}$' or position('..' in input->>'discordUsername')>0 then raise exception 'Invalid username';end if;
 if input->>'date' !~ '^\d{4}-\d{2}-\d{2}$' or input->>'time' !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'Invalid schedule';end if;
 scheduled:=((input->>'date')::date+(input->>'time')::time) at time zone 'Asia/Jakarta';
 if scheduled<=now() or scheduled>now()+interval '366 days' then raise exception 'Invalid schedule';end if;
 select array_agg(p.id) into recipients from public.profiles p where p.is_active and p.division='Medical Service' and (input->>'specialty')=any(string_to_array(p.job_title,', '));
 if coalesce(cardinality(recipients),0)=0 then raise exception 'Specialty unavailable';end if;
 foreach bucket_key in array array['ip:'||request_fingerprint,'discord:'||md5(input->>'discordUsername')] loop
  insert into public.civilian_consultation_limits as limits(bucket,window_start,request_count) values(bucket_key,now(),1)
  on conflict(bucket) do update set window_start=case when limits.window_start<now()-interval '1 hour' then now() else limits.window_start end,request_count=case when limits.window_start<now()-interval '1 hour' then 1 else limits.request_count+1 end returning request_count into n;
  if n>3 then raise exception 'Rate limit exceeded';end if;
 end loop;
 delete from public.civilian_consultation_limits where window_start<now()-interval '1 day';
 insert into public.civilian_consultations(name,specialty,appointment_date,appointment_time,discord_username,complaint,guest_token_hash,guest_expires_at)
 values(trim(input->>'name'),input->>'specialty',(input->>'date')::date,(input->>'time')::time,trim(input->>'discordUsername'),trim(input->>'complaint'),token_hash,null) returning id into request_id;
 insert into public.civilian_consultation_recipients select request_id,unnest(recipients);
 insert into public.notifications(recipient_id,title,body,type,is_mentioned,target_path) select recipient,'Konsultasi civilian baru',trim(input->>'name')||' · '||(input->>'specialty')||' · '||(input->>'date')||' '||(input->>'time')||' WIB','appointment',true,'/consultations/'||request_id::text from unnest(recipients) recipient;
 return request_id;
end;$$;

create or replace function public.read_civilian_conversation(token_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.civilian_consultations; result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 select * into c from public.civilian_consultations where guest_token_hash=token_hash and (completed_at is null or history_delete_at>now());
 if not found then raise exception 'Conversation unavailable';end if;
 select jsonb_build_object('id',c.id,'name',c.name,'specialty',c.specialty,'date',c.appointment_date,'time',c.appointment_time,'complaint',c.complaint,'expiresAt',c.history_delete_at,'completedAt',c.completed_at,'historyDeleteAt',c.history_delete_at,'status',case when c.completed_at is null then 'open' else 'completed' end,
 'doctors',coalesce((select jsonb_agg(p.display_name) from public.civilian_consultation_recipients r join public.profiles p on p.id=r.recipient_id where r.consultation_id=c.id),'[]'::jsonb),
 'unread', (select count(*) from public.consultation_messages m where m.consultation_id=c.id and m.sender_kind='doctor' and m.created_at>c.guest_read_at),
 'messages',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'body',m.body,'sender',m.sender_kind,'senderName',case when m.sender_kind='civilian' then c.name else (select p.display_name from public.profiles p where p.id=m.sender_id) end,'createdAt',m.created_at) order by m.created_at,m.id) from (select * from public.consultation_messages where consultation_id=c.id order by created_at desc,id desc limit 500) m),'[]'::jsonb)) into result;
 return result;
end;$$;
create or replace function public.send_consultation_message(conversation_id uuid,message_body text,guest_hash text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare kind text; author uuid; result uuid; c public.civilian_consultations; total integer;
begin
 select * into c from public.civilian_consultations where id=conversation_id for update;
 if not found then raise exception 'Conversation unavailable';end if;
 if auth.role()='service_role' then
  if guest_hash is null or c.guest_token_hash is distinct from guest_hash then raise exception 'Forbidden';end if;
  kind:='civilian';author:=null;
 else
  if not public.is_active_member() or not exists(select 1 from public.civilian_consultation_recipients r where r.consultation_id=c.id and r.recipient_id=auth.uid()) then raise exception 'Forbidden';end if;
  kind:='doctor';author:=auth.uid();
 end if;
 if c.completed_at is not null then raise exception 'Consultation completed';end if;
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

create or replace function public.mark_civilian_conversation_read(token_hash text,seen_at timestamptz) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 update public.civilian_consultations set guest_read_at=greatest(guest_read_at,least(seen_at,now())) where guest_token_hash=token_hash and (completed_at is null or history_delete_at>now());
end;$$;

-- Access ends exactly at 72 hours, independently of the physical cleanup job.
drop policy consultation_messages_read on public.consultation_messages;
create policy consultation_messages_read on public.consultation_messages for select to authenticated using(
 public.is_active_member() and exists(select 1 from public.civilian_consultation_recipients r
 join public.civilian_consultations c on c.id=r.consultation_id
 where r.consultation_id=consultation_messages.consultation_id and r.recipient_id=auth.uid()
 and (c.completed_at is null or c.history_delete_at>now()))
);

create function public.purge_completed_consultation_messages() returns integer
language plpgsql security definer set search_path='' as $$
declare c record; total integer:=0;
begin
 for c in select id from public.civilian_consultations where history_delete_at<=now() and history_deleted_at is null order by history_delete_at limit 500 for update skip locked loop
  delete from public.consultation_messages where consultation_id=c.id;
  update public.civilian_consultations set history_deleted_at=now(),guest_token_hash=null,guest_expires_at=null where id=c.id;
  total:=total+1;
 end loop;
 return total;
end;$$;
revoke all on function public.purge_completed_consultation_messages() from public,anon,authenticated;
grant execute on function public.purge_completed_consultation_messages() to service_role;

-- Scheduler: run in Supabase SQL Editor as postgres. Failure rolls back migration.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('sahd-consultation-history-cleanup','* * * * *','select public.purge_completed_consultation_messages();');
commit;
