// An in-process Postgres with the real SAHD migrations applied, so repositories are tested against the
// same tables, grants, triggers and RLS policies as Supabase. Only the Supabase-owned parts are stubbed.
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

const migrations = new URL("../../supabase/migrations/", import.meta.url);
const supabaseStub = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage; create schema cron; create schema extensions;
grant usage on schema auth, storage, public to anon, authenticated, service_role;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}', created_at timestamptz default now());
create table auth.identities(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, provider text, identity_data jsonb default '{}');
create table auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text, created_at timestamptz default now());
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create function cron.schedule(text, text, text) returns bigint language sql as $$ select 1::bigint $$;
create table cron.job(jobid bigint, jobname text, schedule text, command text, active boolean);
create function cron.unschedule(text) returns boolean language sql as $$ select true $$;
create publication supabase_realtime;
-- Supabase grants table access to its API roles by default; migrations revoke what must stay closed.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

export async function createPortalDb() {
	const pg = await PGlite.create();
	await pg.exec(supabaseStub);
	for (const file of readdirSync(migrations).filter((f) => f.endsWith(".sql")).sort()) {
		const source = readFileSync(new URL(file, migrations), "utf8").replace(/create extension[^;]*;/gi, "");
		try {
			await pg.exec(source);
		} catch (error) {
			throw new Error(`${file}: ${error.message}`, { cause: error });
		}
	}
	const tx = drizzle(pg);
	// Counted like round trips: runAsMember must stay at begin, the query and commit.
	const sent = [];
	const connect = async () => ({
		tx,
		run: async (text) => {
			sent.push(text);
			await pg.exec(text);
		},
		release() {},
	});
	return { pg, db: { connect }, sent };
}
