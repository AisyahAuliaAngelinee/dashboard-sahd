import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

export type Database = PgDatabase<PgQueryResultHKT>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** JWT claims already verified by Supabase Auth. */
export type MemberClaims = { sub: string; session_id: string };

/**
 * Runs `work` exactly as PostgREST would for this member: the connection takes the `authenticated` role and
 * the member's claims, so every grant and RLS policy applies. Both settings are local to the transaction and
 * disappear with it, which is what makes this safe on a shared connection pool.
 */
export function runAsMember<T>(
	db: Database,
	claims: MemberClaims,
	work: (tx: Transaction) => Promise<T>,
): Promise<T> {
	const jwt = JSON.stringify({ ...claims, role: "authenticated" });
	return db.transaction(async (tx) => {
		await tx.execute(
			sql`select set_config('request.jwt.claims', ${jwt}, true), set_config('request.jwt.claim.sub', ${claims.sub}, true), set_config('request.jwt.claim.role', 'authenticated', true), set_config('role', 'authenticated', true)`,
		);
		return work(tx);
	});
}
