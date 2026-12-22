-- Install with the corresponding application update (lib/discord-membership.ts STAFF_ROLE_IDS).
-- 1. A Patient who also holds a SAHD staff role may log in; Patient with no staff role stays denied.
-- 2. Every Discord position role that matches a portal position is synced (was only 4 doctor/director roles).
-- 3. A missing division role is inferred from division-specific position roles (e.g. Medical Student -> Medical Service).
-- Admin/HR/Finance/etc. never grant portal admin privileges; access_role stays managed in Admin Panel.
begin;
create or replace function public.register_verified_discord_session(verified_user uuid,verified_session uuid,verified_roles text[])
returns boolean language plpgsql security definer set search_path='' as $$
declare account auth.users; started timestamptz; image_url text; selected_division text; selected_positions text[]; old_profile public.profiles;
 -- Keep in sync with STAFF_ROLE_IDS in lib/discord-membership.ts.
 staff_roles constant text[]:=array[
  '1329427950201995284', -- Admin
  '1374659182992822292', -- Advisor
  '1329347865381699602', -- Chief
  '1338833357093474328', -- Finance
  '1382224741682778163', -- Doctor - Resident
  '1382231790978076776', -- Medical Service
  '1563870624911196180', -- Event Staff
  '1351563773135294474', -- Public Relations
  '1339080057322471454', -- Paramedic
  '1338831133747707974', -- Fire Department
  '1329347443132731422', -- Human Resource
  '1382218155774181508', -- Deputy
  '1382217768283279381', -- Captain
  '1338833106983194636', -- Doctor - Attending
  '1329343996425666592', -- First Responder
  '1382224822699819048', -- Doctor - General Practitioner
  '1329342018048098374', -- Trainee
  '1482655729335799929', -- Lieutenant
  '1354732065748287578', -- Firefighter
  '1374707078286807060', -- Medical Student
  '1374658172450766908', -- Director
  '1374659075958112276'  -- Deputy Director
 ];
 medical_position_roles constant text[]:=array['1382224822699819048','1382224741682778163','1338833106983194636','1374707078286807060'];
 fire_position_roles constant text[]:=array['1329343996425666592','1354732065748287578','1482655729335799929','1382217768283279381'];
 synced_positions constant text[]:=array['Trainee','Director','Deputy Director','Advisor','Chief','Deputy','General Practitioner','Doctor Resident','Doctor Attending','Medical Student','First Responder','Firefighter','Lieutenant','Captain'];
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 if verified_roles is null or cardinality(verified_roles)>250 or exists(select 1 from unnest(verified_roles) r where r is null or r !~ '^[0-9]{17,20}$') then raise exception 'Invalid Discord roles';end if;
 -- Patient (1338835105841676322) is allowed only together with a staff role.
 if '1338835105841676322'=any(verified_roles) and not (verified_roles && staff_roles) then return false;end if;
 if '1382231790978076776'=any(verified_roles) and '1338831133747707974'=any(verified_roles) then raise exception 'Conflicting Discord divisions';end if;
 selected_division=case
  when '1382231790978076776'=any(verified_roles) then 'Medical Service'
  when '1338831133747707974'=any(verified_roles) then 'Fire Department'
  when verified_roles && medical_position_roles and verified_roles && fire_position_roles then null
  when verified_roles && medical_position_roles then 'Medical Service'
  when verified_roles && fire_position_roles then 'Fire Department'
  else null end;
 select s.created_at into started from auth.sessions s where s.id=verified_session and s.user_id=verified_user;
 if started is null or started<=now()-interval '7 days' then return false;end if;
 select * into account from auth.users where id=verified_user;
 if not found or not exists(select 1 from auth.identities where user_id=verified_user and provider='discord') then return false;end if;
 -- Removed members are never automatically restored by logging in again.
 if exists(select 1 from public.profiles where id=verified_user and not is_active) then return false;end if;
 image_url=coalesce(account.raw_user_meta_data->>'avatar_url',account.raw_user_meta_data->>'picture');
 insert into public.profiles(id,display_name,providers,provider_avatar_url)
 values(verified_user,left(coalesce(nullif(trim(account.raw_user_meta_data->>'display_name'),''),nullif(trim(account.raw_user_meta_data->>'full_name'),''),'Member'),100),array['Discord'],case when image_url ~ '^https://[^/@[:space:]]+([/:?#]|$)' then image_url else null end)
 on conflict(id) do nothing;
 select * into old_profile from public.profiles where id=verified_user for update;
 -- Positions with a Discord role are authoritative from Discord. Preserve unmapped specialties.
 select coalesce(array_agg(p order by p),'{}'::text[]) into selected_positions from (
  select distinct p from unnest(string_to_array(coalesce(old_profile.job_title,''),', ')) p
  where p<>'' and not p=any(synced_positions)
  and public.valid_member_positions(selected_division,p)
  union
  select p from (values
   ('1374658172450766908','Director'),
   ('1374659075958112276','Deputy Director'),
   ('1374659182992822292','Advisor'),
   ('1329347865381699602','Chief'),
   ('1382218155774181508','Deputy'),
   ('1382224822699819048','General Practitioner'),
   ('1382224741682778163','Doctor Resident'),
   ('1338833106983194636','Doctor Attending'),
   ('1374707078286807060','Medical Student'),
   ('1329343996425666592','First Responder'),
   ('1354732065748287578','Firefighter'),
   ('1482655729335799929','Lieutenant'),
   ('1382217768283279381','Captain')
  ) mapping(role_id,p) where role_id=any(verified_roles) and public.valid_member_positions(selected_division,p)
 ) positions;
 if cardinality(selected_positions)=0 then selected_positions=array['Trainee'];end if;
 if not public.valid_member_positions(selected_division,array_to_string(selected_positions,', ')) then raise exception 'Invalid synced positions';end if;
 update public.profiles set division=selected_division,job_title=array_to_string(selected_positions,', '),discord_synced_at=now() where id=verified_user;
 if old_profile.division is distinct from selected_division or old_profile.job_title is distinct from array_to_string(selected_positions,', ') then
  insert into public.assignment_audit(actor_id,target_id,previous_role,previous_division,new_role,new_division,details)
  values(verified_user,verified_user,old_profile.role,old_profile.division,old_profile.role,selected_division,jsonb_build_object('action','discord_role_sync','previous_position',old_profile.job_title,'position',array_to_string(selected_positions,', ')));
 end if;
 insert into public.verified_discord_sessions(session_id,user_id) values(verified_session,verified_user) on conflict(session_id) do nothing;
 return true;
end;$$;
revoke all on function public.register_verified_discord_session(uuid,uuid,text[]) from public,anon,authenticated;
grant execute on function public.register_verified_discord_session(uuid,uuid,text[]) to service_role;
commit;
