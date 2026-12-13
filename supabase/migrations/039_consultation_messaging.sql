-- Apply after 038 in development and production before releasing the new form.
begin;
alter table public.civilian_consultations alter column discord_id drop not null;
alter table public.civilian_consultations add column discord_username text check(discord_username ~ '^[a-z0-9_.]{2,32}$' and position('..' in discord_username)=0);
grant select(discord_username) on public.civilian_consultations to authenticated;
-- Existing links cannot outlive their original expiry or appointment.
update public.civilian_consultations set guest_expires_at=least(guest_expires_at,(appointment_date+appointment_time) at time zone 'Asia/Jakarta') where guest_expires_at is not null;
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
 values(trim(input->>'name'),input->>'specialty',(input->>'date')::date,(input->>'time')::time,trim(input->>'discordUsername'),trim(input->>'complaint'),token_hash,scheduled) returning id into request_id;
 insert into public.civilian_consultation_recipients select request_id,unnest(recipients);
 insert into public.notifications(recipient_id,title,body,type,is_mentioned,target_path) select recipient,'Konsultasi civilian baru',trim(input->>'name')||' · '||(input->>'specialty')||' · '||(input->>'date')||' '||(input->>'time')||' WIB','appointment',true,'/consultations/'||request_id::text from unnest(recipients) recipient;
 return request_id;
end;$$;

create or replace function public.read_civilian_conversation(token_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.civilian_consultations; result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 select * into c from public.civilian_consultations where guest_token_hash=token_hash and guest_expires_at>now();
 if not found then raise exception 'Conversation unavailable';end if;
 select jsonb_build_object('id',c.id,'name',c.name,'specialty',c.specialty,'date',c.appointment_date,'time',c.appointment_time,'complaint',c.complaint,'expiresAt',c.guest_expires_at,
 'doctors',coalesce((select jsonb_agg(p.display_name) from public.civilian_consultation_recipients r join public.profiles p on p.id=r.recipient_id where r.consultation_id=c.id),'[]'::jsonb),
 'unread', (select count(*) from public.consultation_messages m where m.consultation_id=c.id and m.sender_kind='doctor' and m.created_at>c.guest_read_at),
 'messages',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'body',m.body,'sender',m.sender_kind,'senderName',case when m.sender_kind='civilian' then c.name else (select p.display_name from public.profiles p where p.id=m.sender_id) end,'createdAt',m.created_at) order by m.created_at,m.id) from (select * from public.consultation_messages where consultation_id=c.id order by created_at desc,id desc limit 500) m),'[]'::jsonb)) into result;
 return result;
end;$$;

commit;
