import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { isUuid } from "../http/validate";

/** Drizzle inside a member's transaction. */
export type Transaction = Omit<PgDatabase<PgQueryResultHKT>, "transaction">;
/** One connection that nobody else uses until it is released. */
export type Connection = {
	tx: Transaction;
	/** Runs plain SQL, possibly several statements, in one round trip. Returns the last command's name. */
	run: (text: string) => Promise<string | undefined>;
	/** Returns the connection to the pool, or closes it when its state is unknown. */
	release: (broken?: boolean) => void;
};
export type Database = { connect: () => Promise<Connection> };
/** JWT claims already verified by Supabase Auth. */
export type MemberClaims = { sub: string; session_id: string };

/**
 * Opens the transaction and takes the member's identity in one message, which saves a round trip to the
 * database. The text has no parameters, so only strict UUIDs may be placed in it.
 */
function beginAs({ sub, session_id }: MemberClaims) {
	if (!isUuid(sub) || !isUuid(session_id)) throw new Error("Invalid member claims");
	const jwt = JSON.stringify({ sub, session_id, role: "authenticated" });
	return `begin; select set_config('request.jwt.claims', '${jwt}', true), set_config('request.jwt.claim.sub', '${sub}', true), set_config('request.jwt.claim.role', 'authenticated', true), set_config('role', 'authenticated', true)`;
}

/**
 * Runs `work` exactly as PostgREST would for this member: the connection takes the `authenticated` role and
 * the member's claims, so every grant and RLS policy applies. Both settings are local to the transaction and
 * disappear with it, which is what makes this safe on a shared connection pool.
 *
 * `work` starts only after the database confirmed the identity; never send both at once.
 */
export async function runAsMember<T>(
	db: Database,
	claims: MemberClaims,
	work: (tx: Transaction) => Promise<T>,
): Promise<T> {
	const begin = beginAs(claims);
	const { tx, run, release } = await db.connect();
	let broken = false;
	try {
		await run(begin);
		const result = await work(tx);
		// Postgres answers ROLLBACK when a statement failed, even if `work` swallowed the error.
		if ((await run("commit")) === "ROLLBACK") throw new Error("Transaction was rolled back");
		return result;
	} catch (error) {
		await run("rollback").catch(() => {
			broken = true;
		});
		throw error;
	} finally {
		release(broken);
	}
}
