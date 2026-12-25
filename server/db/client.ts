import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type QueryResult } from "pg";
import type { Database } from "./member-session";

export class DatabaseNotConfigured extends Error {
	constructor() {
		super("DATABASE_URL belum diisi di server.");
	}
}

const local = /@(localhost|127\.0\.0\.1)[:/]/;
// Kept on globalThis so hot reloads in development reuse one pool instead of leaking connections.
const store = globalThis as typeof globalThis & { sahdPool?: Pool };

function openPool(url: string) {
	const pool = new Pool({
		connectionString: url,
		max: 5,
		idleTimeoutMillis: 20_000,
		connectionTimeoutMillis: 10_000,
		ssl: local.test(url) ? false : { rejectUnauthorized: false },
	});
	// A dropped connection is replaced on the next query. Without listeners Node would stop the process.
	const ignore = () => {};
	pool.on("error", ignore);
	pool.on("connect", (client) => client.on("error", ignore));
	return pool;
}

/**
 * The connection is privileged and bypasses RLS on its own: only server/auth/member.ts may use it, through
 * runAsMember. Queries are never named: Supabase's transaction pooler (port 6543) has no prepared statements.
 */
export function database(): Database {
	const url = process.env.DATABASE_URL;
	if (!url) throw new DatabaseNotConfigured();
	const pool = (store.sahdPool ??= openPool(url));
	return {
		async connect() {
			const client = await pool.connect();
			return {
				tx: drizzle(client),
				async run(text) {
					// Several statements give an array of results, which the types of pg do not mention.
					const results = (await client.query(text)) as QueryResult | QueryResult[];
					return [results].flat().at(-1)?.command;
				},
				release: (broken) => client.release(broken),
			};
		},
	};
}
