-- Install with the corresponding application update: existing sessions must sign in again.
-- Discord OAuth may create an auth.users record, but only verified members get a portal profile.
begin;
alter table public.profiles add column discord_synced_at timestamptz;
create table public.verified_discord_sessions (
 session_id uuid primary key references auth.sessions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 verified_at timestamptz not null default now()
);
alter table public.verified_discord_sessions enable row level security;
revoke all on public.verified_discord_sessions from public,anon,authenticated;

create or replace function public.create_member_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 -- The server callback creates the profile after checking server membership and blocked roles.
 return new;
end;$$;

create function public.register_verified_discord_session(verified_user uuid,verified_session uuid,verified_roles text[])
returns boolean language plpgsql security definer set search_path='' as $$
declare account auth.users; started timestamptz; image_url text; selected_division text; selected_positions text[]; old_profile public.profiles;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Forbidden';end if;
 if verified_roles is null or cardinality(verified_roles)>250 or exists(select 1 from unnest(verified_roles) r where r is null or r !~ '^[0-9]{17,20}$') then raise exception 'Invalid Discord roles';end if;
 if '1338835105841676322'=any(verified_roles) then return false;end if;
 if '1382231790978076776'=any(verified_roles) and '1338831133747707974'=any(verified_roles) then raise exception 'Conflicting Discord divisions';end if;
 selected_division=case when '1382231790978076776'=any(verified_roles) then 'Medical Service' when '1338831133747707974'=any(verified_roles) then 'Fire Department' else null end;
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
 -- These four positions are authoritative from Discord. Preserve unmapped specialties/teams.
 select coalesce(array_agg(p order by p),'{}'::text[]) into selected_positions from (
  select distinct p from unnest(string_to_array(coalesce(old_profile.job_title,''),', ')) p
  where p not in ('','Trainee','Director','General Practitioner','Doctor Resident','Doctor Attending')
  and public.valid_member_positions(selected_division,p)
  union
  select p from (values
   ('1374658172450766908','Director'),
   ('1382224822699819048','General Practitioner'),
   ('1382224741682778163','Doctor Resident'),
   ('1338833106983194636','Doctor Attending')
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

create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join auth.sessions s on s.user_id=p.id
 join public.verified_discord_sessions v on v.session_id=s.id and v.user_id=p.id
 where p.id=auth.uid() and p.is_active and s.id::text=auth.jwt()->>'session_id'
 and s.created_at>now()-interval '7 days');
$$;
revoke all on function public.is_active_member() from public,anon;
grant execute on function public.is_active_member() to authenticated;
create or replace function public.is_portal_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select public.is_active_member() and exists(select 1 from public.profiles where id=auth.uid() and is_active and access_role in ('Admin','Superadmin'));
$$;
commit;
