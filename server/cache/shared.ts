import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import type { Member } from "../auth/member";
import type { Transaction } from "../db/member-session";

/** Rows every active member sees identically. Anything personal must never be cached here. */
export type SharedTag =
	| "members"
	| "announcements"
	| "consents"
	| "medical-reports"
	| "fire-reports"
	| "plastic-reports";

/** Upper bound for changes made outside the app (scheduled trash purge, SQL Editor). */
const MAX_AGE_SECONDS = 60;

/**
 * Reads through the server cache. The caller is already an authorized member, and a miss still runs under
 * that member's RLS, so the cache never holds more than an active member may read. Failures are not cached.
 */
export function sharedRead<T>(
	member: Member,
	tag: SharedTag,
	name: string,
	read: (tx: Transaction) => Promise<T>,
): Promise<T> {
	return unstable_cache(() => member.db(read), ["sahd", tag, name], {
		tags: [tag],
		revalidate: MAX_AGE_SECONDS,
	})();
}

/** Call after a successful write: the next read is fresh, never stale. */
export function invalidate(...tags: SharedTag[]) {
	tags.forEach((tag) => revalidateTag(tag, { expire: 0 }));
}
