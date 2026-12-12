begin;
-- Specialties are additional Medical Service assignments, managed in Admin Panel.
create or replace function public.valid_member_positions(d text,p text) returns boolean language sql immutable set search_path='' as $$
 select p is null or p='Trainee' or (d in ('Medical Service','Fire Department') and cardinality(string_to_array(p,', ')) between 1 and 10 and cardinality(string_to_array(p,', '))=(select count(distinct x) from unnest(string_to_array(p,', ')) x) and string_to_array(p,', ') <@ (array['Deputy','Chief','Advisor','Deputy Director','Director']::text[] || case when d='Medical Service' then array['General Practitioner','Doctor Resident','Doctor Attending','Medical Student','Anesthesiology','Psychiatry','Neurosurgery','Traumatology','Forensic Medicine']::text[] else array['First Responder','Firefighter','Lieutenant','Captain']::text[] end))
$$;
-- Keep historical staff-created consultations untouched. New civilian requests are read-only.
create table public.civilian_consultations (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 100),
 specialty text not null check(specialty in ('Anesthesiology','Psychiatry','Neurosurgery','Traumatology','Forensic Medicine')),
 appointment_date date not null,
 appointment_time time not null,
 discord_id text not null check(discord_id ~ '^[0-9]{17,20}$'),
 complaint text not null check(length(trim(complaint)) between 1 and 5000),
 created_at timestamptz not null default now()
);
create table public.civilian_consultation_recipients (
 consultation_id uuid not null references public.civilian_consultations(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 primary key(consultation_id,recipient_id)
);
create table public.civilian_consultation_limits (
 bucket text primary key,
 window_start timestamptz not null,
 request_count integer not null
);
alter table public.civilian_consultations enable row level security;
alter table public.civilian_consultation_recipients enable row level security;
alter table public.civilian_consultation_limits enable row level security;
revoke all on public.civilian_consultations,public.civilian_consultation_recipients,public.civilian_consultation_limits from anon,authenticated;
grant select on public.civilian_consultations,public.civilian_consultation_recipients to authenticated;
create policy civilian_recipient_read on public.civilian_consultation_recipients for select to authenticated using(recipient_id=auth.uid() and public.is_active_member());
create policy civilian_consultation_read on public.civilian_consultations for select to authenticated using(public.is_active_member() and (public.is_portal_admin() or exists(select 1 from public.civilian_consultation_recipients r where r.consultation_id=civilian_consultations.id and r.recipient_id=auth.uid())));
create function public.available_consultation_specialties() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(s order by s),'[]'::jsonb) from unnest(array['Anesthesiology','Psychiatry','Neurosurgery','Traumatology','Forensic Medicine']) s where exists(select 1 from public.profiles p where p.is_active and p.division='Medical Service' and s=any(string_to_array(p.job_title,', ')))
$$;
create function public.submit_civilian_consultation(input jsonb,request_fingerprint text) returns void language plpgsql security definer set search_path='' as $$
declare request_id uuid; recipients uuid[]; n integer; bucket_key text; scheduled timestamptz;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 if request_fingerprint is null or request_fingerprint !~ '^[0-9a-f]{64}$' then raise exception 'Invalid request';end if;
 if jsonb_typeof(input) is distinct from 'object' or not (input ?& array['name','specialty','date','time','discordId','complaint']) then raise exception 'Invalid request';end if;
 if exists(select 1 from unnest(array['name','specialty','date','time','discordId','complaint']) k where jsonb_typeof(input->k) is distinct from 'string') then raise exception 'Invalid request';end if;
 if input->>'date' !~ '^\d{4}-\d{2}-\d{2}$' or input->>'time' !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'Invalid schedule';end if;
 scheduled:=((input->>'date')::date+(input->>'time')::time) at time zone 'Asia/Jakarta';
 if scheduled<=now() or scheduled>now()+interval '366 days' then raise exception 'Invalid schedule';end if;
 select array_agg(p.id) into recipients from public.profiles p where p.is_active and p.division='Medical Service' and (input->>'specialty')=any(string_to_array(p.job_title,', '));
 if coalesce(cardinality(recipients),0)=0 then raise exception 'Specialty unavailable';end if;
 -- Atomic per-IP and per-Discord limits across all application instances.
 foreach bucket_key in array array['ip:'||request_fingerprint,'discord:'||md5(input->>'discordId')] loop
  insert into public.civilian_consultation_limits as limits(bucket,window_start,request_count) values(bucket_key,now(),1)
  on conflict(bucket) do update set window_start=case when limits.window_start<now()-interval '1 hour' then now() else limits.window_start end,request_count=case when limits.window_start<now()-interval '1 hour' then 1 else limits.request_count+1 end returning request_count into n;
  if n>3 then raise exception 'Rate limit exceeded';end if;
 end loop;
 delete from public.civilian_consultation_limits where window_start<now()-interval '1 day';
 insert into public.civilian_consultations(name,specialty,appointment_date,appointment_time,discord_id,complaint)
 values(trim(input->>'name'),input->>'specialty',(input->>'date')::date,(input->>'time')::time,trim(input->>'discordId'),trim(input->>'complaint')) returning id into request_id;
 insert into public.civilian_consultation_recipients select request_id,unnest(recipients);
 insert into public.notifications(recipient_id,title,body,type,is_mentioned,target_path)
 select recipient,'Konsultasi civilian baru',trim(input->>'name')||' · '||(input->>'specialty')||' · '||(input->>'date')||' '||(input->>'time')||' WIB','appointment',true,'/consultations/'||request_id::text from unnest(recipients) recipient;
end;$$;
revoke all on function public.available_consultation_specialties(),public.submit_civilian_consultation(jsonb,text) from public,anon,authenticated;
grant execute on function public.available_consultation_specialties(),public.submit_civilian_consultation(jsonb,text) to service_role;
-- Retire the old staff creation/edit workflow, including direct RPC access.
revoke insert on public.consultations from authenticated;
revoke execute on function public.edit_consultation(uuid,jsonb),public.complete_consultation(uuid),public.cancel_consultation(uuid,text),public.trash_consultations(uuid[]) from authenticated;
alter publication supabase_realtime add table public.civilian_consultations;
commit;
