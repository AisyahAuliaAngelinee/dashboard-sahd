import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { Database } from "./member-session";

export class DatabaseNotConfigured extends Error {
	constructor() {
		super("DATABASE_URL belum diisi di server.");
	}
}

const local = /@(localhost|127\.0\.0\.1)[:/]/;
// Kept on globalThis so hot reloads in development reuse one pool instead of leaking connections.
const store = globalThis as typeof globalThis & { sahdDatabase?: Database };

/**
 * The connection is privileged and bypasses RLS on its own: only server/auth/member.ts may use it, through
 * runAsMember. `prepare: false` is required by Supabase's transaction pooler (port 6543).
 */
export function database(): Database {
	const url = process.env.DATABASE_URL;
	if (!url) throw new DatabaseNotConfigured();
	store.sahdDatabase ??= drizzle(
		postgres(url, {
			prepare: false,
			max: 5,
			idle_timeout: 20,
			connect_timeout: 10,
			ssl: local.test(url) ? false : "require",
		}),
	) as unknown as Database;
	return store.sahdDatabase;
}
