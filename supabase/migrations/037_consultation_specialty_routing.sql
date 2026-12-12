-- Apply after 036. New requests go to all active doctors in the chosen specialty.
-- Existing private conversations keep their original recipient list.
begin;
create or replace function public.create_civilian_conversation(input jsonb,request_fingerprint text,token_hash text) returns uuid language plpgsql security definer set search_path='' as $$
declare request_id uuid; recipients uuid[]; n integer; bucket_key text; scheduled timestamptz;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 if request_fingerprint is null or request_fingerprint !~ '^[0-9a-f]{64}$' or token_hash is null or token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid request';end if;
 if jsonb_typeof(input) is distinct from 'object' or not(input ?& array['name','specialty','date','time','discordId','complaint']) then raise exception 'Invalid request';end if;
 if exists(select 1 from unnest(array['name','specialty','date','time','discordId','complaint']) k where jsonb_typeof(input->k) is distinct from 'string') then raise exception 'Invalid request';end if;
 if input->>'date' !~ '^\d{4}-\d{2}-\d{2}$' or input->>'time' !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'Invalid schedule';end if;
 scheduled:=((input->>'date')::date+(input->>'time')::time) at time zone 'Asia/Jakarta';
 if scheduled<=now() or scheduled>now()+interval '366 days' then raise exception 'Invalid schedule';end if;
 select array_agg(p.id) into recipients from public.profiles p where p.is_active and p.division='Medical Service' and (input->>'specialty')=any(string_to_array(p.job_title,', '));
 if coalesce(cardinality(recipients),0)=0 then raise exception 'Specialty unavailable';end if;
 foreach bucket_key in array array['ip:'||request_fingerprint,'discord:'||md5(input->>'discordId')] loop
  insert into public.civilian_consultation_limits as limits(bucket,window_start,request_count) values(bucket_key,now(),1)
  on conflict(bucket) do update set window_start=case when limits.window_start<now()-interval '1 hour' then now() else limits.window_start end,request_count=case when limits.window_start<now()-interval '1 hour' then 1 else limits.request_count+1 end returning request_count into n;
  if n>3 then raise exception 'Rate limit exceeded';end if;
 end loop;
 delete from public.civilian_consultation_limits where window_start<now()-interval '1 day';
 insert into public.civilian_consultations(name,specialty,appointment_date,appointment_time,discord_id,complaint,guest_token_hash,guest_expires_at)
 values(trim(input->>'name'),input->>'specialty',(input->>'date')::date,(input->>'time')::time,trim(input->>'discordId'),trim(input->>'complaint'),token_hash,now()+interval '30 days') returning id into request_id;
 insert into public.civilian_consultation_recipients select request_id,unnest(recipients);
 insert into public.notifications(recipient_id,title,body,type,is_mentioned,target_path) select recipient,'Konsultasi civilian baru',trim(input->>'name')||' · '||(input->>'specialty')||' · '||(input->>'date')||' '||(input->>'time')||' WIB','appointment',true,'/consultations/'||request_id::text from unnest(recipients) recipient;
 return request_id;
end;$$;

commit;
