import { eq, sql } from "drizzle-orm";
import type { Transaction } from "../db/member-session";
import { memberDirectory, profiles } from "../db/schema";
import { textArray } from "./sql";

/** The caller's profile when the session is verified and the account is active. */
export async function findActiveProfile(tx: Transaction, id: string) {
	const [row] = await tx
		.select()
		.from(profiles)
		.where(sql`${profiles.id} = ${id} and ${profiles.is_active} and public.is_active_member()`);
	return row;
}
export type ProfileRow = NonNullable<Awaited<ReturnType<typeof findActiveProfile>>>;

export async function findProfile(tx: Transaction, id: string) {
	const [row] = await tx.select().from(profiles).where(eq(profiles.id, id));
	return row;
}

export const listDirectory = (tx: Transaction) =>
	tx.select().from(memberDirectory).orderBy(memberDirectory.display_name);
export type DirectoryRow = Awaited<ReturnType<typeof listDirectory>>[number];

/** Members may only update the profile columns granted to them. */
export async function updateOwnProfile(
	tx: Transaction,
	id: string,
	values: Partial<
		Pick<
			typeof profiles.$inferInsert,
			| "display_name"
			| "badge_number"
			| "notifications_enabled"
			| "avatar_path"
			| "tutorial_completed_at"
		>
	>,
) {
	await tx.update(profiles).set(values).where(eq(profiles.id, id));
}

export type Assignment = {
	id: string;
	role: string;
	division: string | null;
	position: string | null;
	teams: string[];
};
export const assignMember = (tx: Transaction, a: Assignment) =>
	tx.execute(
		sql`select public.assign_member_directory(${a.id}::uuid, ${a.role}, ${a.division}, ${a.position}, ${textArray(a.teams)})`,
	);
export const manageMember = (
	tx: Transaction,
	m: Assignment & { name: string; access: string; remove: boolean },
) =>
	tx.execute(
		sql`select public.manage_portal_member(${m.id}::uuid, ${m.name}, ${m.role}, ${m.division}, ${m.position}, ${textArray(m.teams)}, ${m.access}, ${m.remove})`,
	);
