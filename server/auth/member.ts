import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loginIsCurrent } from "@/lib/auth-session";
import { hasDiscordAccess } from "@/lib/discord-access";
import type { Profile } from "@/lib/portal-data";
import { sessionClient } from "@/lib/supabase/server";
import { database } from "../db/client";
import { runAsMember, type MemberClaims, type Transaction } from "../db/member-session";
import { findActiveProfile, type ProfileRow } from "../models/members";

export type Member = {
	id: string;
	profile: Profile;
	row: ProfileRow;
	/** Database access limited by this member's RLS. */
	db: <T>(work: (tx: Transaction) => Promise<T>) => Promise<T>;
	/** Supabase client with the member's session, for Auth and Storage. */
	supabase: SupabaseClient;
};

const toProfile = (row: ProfileRow): Profile => ({
	id: row.id,
	name: row.display_name,
	role: row.role,
	division: row.division || "",
	position: row.job_title || "",
	accessRole: row.access_role as Profile["accessRole"],
	teams: row.teams,
	providers: [],
	avatar: "",
	notifications: row.notifications_enabled,
});

/** Claims are verified locally with the project's public signing key; no request to the Auth server. */
async function verifiedClaims(client: SupabaseClient): Promise<MemberClaims | null> {
	const { data, error } = await client.auth.getClaims();
	if (error || !data || !loginIsCurrent(data.claims)) return null;
	const { sub, session_id } = data.claims;
	return (await hasDiscordAccess({ id: sub })) ? { sub, session_id } : null;
}

/**
 * The signed-in, active, Discord-verified member, or null. This is the only gate: pages and route handlers
 * all come through here. `cache` shares one check between the layout and page of a render.
 *
 * The database confirms the session on every call (is_active_member), so logout, removal and the seven-day
 * limit take effect immediately even though the JWT itself is checked locally.
 */
export const currentMember = cache(async (): Promise<Member | null> => {
	const supabase = await sessionClient();
	const claims = supabase && (await verifiedClaims(supabase));
	if (!claims) return null;
	const db: Member["db"] = (work) => runAsMember(database(), claims, work);
	const row = await db((tx) => findActiveProfile(tx, claims.sub));
	return row ? { id: row.id, profile: toProfile(row), row, db, supabase } : null;
});
