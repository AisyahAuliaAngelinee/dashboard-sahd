// Loads real route handlers with the session, origin check and Next cache replaced by test doubles.
import { mock } from "./typescript-hooks.mjs";

export const session = { member: null, origin: true, invalidated: [] };
mock("server/auth/member", { currentMember: async () => session.member });
mock("lib/supabase/server", { validOrigin: () => session.origin });
mock("next/cache", {
	revalidateTag: (tag) => session.invalidated.push(tag),
	unstable_cache: (read) => read,
});

export const testMember = (id, access_role = "Member") => ({
	id,
	row: { id, access_role },
	profile: { id, name: "Doctor", role: "SAHD", accessRole: access_role, division: "", teams: [], providers: [], avatar: "", notifications: true },
	db: (work) => work({}),
});
export const jsonRequest = (path, method, body) =>
	new Request(`https://example.com${path}`, {
		method,
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
