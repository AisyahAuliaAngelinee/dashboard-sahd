-- Apply after 040 in Supabase SQL Editor as postgres.
-- Appointment dates and times are WIB (Asia/Jakarta).
begin;
create index consultation_pending_schedule on public.civilian_consultations(appointment_date,appointment_time) where completed_at is null;

create function public.auto_complete_civilian_consultations() returns integer
language plpgsql security definer set search_path='' as $$
declare c record; total integer:=0; deadline timestamptz;
begin
 for c in select id,appointment_date,appointment_time from public.civilian_consultations
 where completed_at is null and ((appointment_date+appointment_time) at time zone 'Asia/Jakarta')+interval '24 hours'<=now()
 order by appointment_date,appointment_time limit 500 for update skip locked loop
  deadline:=((c.appointment_date+c.appointment_time) at time zone 'Asia/Jakarta')+interval '24 hours';
  update public.civilian_consultations set completed_at=deadline,completed_by=null,history_delete_at=deadline+interval '72 hours',guest_expires_at=deadline+interval '72 hours' where id=c.id;
  total:=total+1;
 end loop;
 return total;
end;$$;
revoke all on function public.auto_complete_civilian_consultations() from public,anon,authenticated;
grant execute on function public.auto_complete_civilian_consultations() to service_role;

create or replace function public.complete_civilian_consultation(conversation_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c public.civilian_consultations; completed timestamptz;
begin
 if auth.role() is distinct from 'authenticated' or not public.is_active_member() or not exists(
  select 1 from public.civilian_consultation_recipients where consultation_id=conversation_id and recipient_id=auth.uid()
 ) then raise exception 'Forbidden';end if;
 select * into c from public.civilian_consultations where id=conversation_id for update;
 if not found then raise exception 'Conversation unavailable';end if;
 if c.completed_at is null then
  completed:=least(clock_timestamp(),((c.appointment_date+c.appointment_time) at time zone 'Asia/Jakarta')+interval '24 hours');
  update public.civilian_consultations set completed_at=completed,completed_by=case when clock_timestamp() < ((c.appointment_date+c.appointment_time) at time zone 'Asia/Jakarta')+interval '24 hours' then auth.uid() else null end,history_delete_at=completed+interval '72 hours',guest_expires_at=completed+interval '72 hours' where id=c.id returning * into c;
 end if;
 return jsonb_build_object('status','completed','completedAt',c.completed_at,'historyDeleteAt',c.history_delete_at);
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
 if c.completed_at is not null or clock_timestamp()>=((c.appointment_date+c.appointment_time) at time zone 'Asia/Jakarta')+interval '24 hours' then raise exception 'Consultation completed';end if;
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

create or replace function public.read_civilian_conversation(token_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.civilian_consultations; result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 select * into c from public.civilian_consultations where guest_token_hash=token_hash and (coalesce(history_delete_at,((appointment_date+appointment_time) at time zone 'Asia/Jakarta')+interval '96 hours')>now());
 if not found then raise exception 'Conversation unavailable';end if;
 if c.completed_at is null and now()>=((c.appointment_date+c.appointment_time) at time zone 'Asia/Jakarta')+interval '24 hours' then
  c.completed_at:=((c.appointment_date+c.appointment_time) at time zone 'Asia/Jakarta')+interval '24 hours';c.history_delete_at:=c.completed_at+interval '72 hours';
 end if;
 select jsonb_build_object('id',c.id,'name',c.name,'specialty',c.specialty,'date',c.appointment_date,'time',c.appointment_time,'complaint',c.complaint,'expiresAt',c.history_delete_at,'completedAt',c.completed_at,'historyDeleteAt',c.history_delete_at,'status',case when c.completed_at is null then 'open' else 'completed' end,
 'doctors',coalesce((select jsonb_agg(p.display_name) from public.civilian_consultation_recipients r join public.profiles p on p.id=r.recipient_id where r.consultation_id=c.id),'[]'::jsonb),
 'unread', (select count(*) from public.consultation_messages m where m.consultation_id=c.id and m.sender_kind='doctor' and m.created_at>c.guest_read_at),
 'messages',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'body',m.body,'sender',m.sender_kind,'senderName',case when m.sender_kind='civilian' then c.name else (select p.display_name from public.profiles p where p.id=m.sender_id) end,'createdAt',m.created_at) order by m.created_at,m.id) from (select * from public.consultation_messages where consultation_id=c.id order by created_at desc,id desc limit 500) m),'[]'::jsonb)) into result;
 return result;
end;$$;

-- Expired history stays inaccessible even if the scheduler is delayed.
drop policy consultation_messages_read on public.consultation_messages;
create policy consultation_messages_read on public.consultation_messages for select to authenticated using(
 public.is_active_member() and exists(select 1 from public.civilian_consultation_recipients r
 join public.civilian_consultations c on c.id=r.consultation_id
 where r.consultation_id=consultation_messages.consultation_id and r.recipient_id=auth.uid()
 and coalesce(c.history_delete_at,((c.appointment_date+c.appointment_time) at time zone 'Asia/Jakarta')+interval '96 hours')>now())
);
-- Reuse the existing cleanup function/job; auto-complete runs before deletion.
create or replace function public.purge_completed_consultation_messages() returns integer
language plpgsql security definer set search_path='' as $$
declare c record; total integer:=0;
begin
 perform public.auto_complete_civilian_consultations();
 for c in select id from public.civilian_consultations where history_delete_at<=now() and history_deleted_at is null order by history_delete_at limit 500 for update skip locked loop
  delete from public.consultation_messages where consultation_id=c.id;
  update public.civilian_consultations set history_deleted_at=now(),guest_token_hash=null,guest_expires_at=null where id=c.id;
  total:=total+1;
 end loop;
 return total;
end;$$;

-- Scheduler: same named job as 040, without creating a duplicate.
select cron.schedule('sahd-consultation-history-cleanup','* * * * *','select public.purge_completed_consultation_messages();');
commit;
