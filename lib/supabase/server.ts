import "server-only";
import { localDemoAllowed } from "@/lib/demo-access";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import {
	canonicalOrigin,
	portalOrigin,
	sessionCookieOptions,
} from "@/lib/auth-session";
export function demoAllowed() {
	return localDemoAllowed(process.env.NODE_ENV, process.env.VERCEL);
}
/**
 * Supabase client carrying the visitor's cookies, or null when Supabase is not configured. It proves nothing
 * about the visitor: use currentMember() (server/auth/member.ts) to require a signed-in, active member.
 */
export async function sessionClient() {
	const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
		key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
	if (!url || !key) return null;
	const jar = await cookies();
	return createServerClient(url, key, {
		cookieOptions: sessionCookieOptions(process.env.NODE_ENV === "production"),
		cookies: {
			getAll: () => jar.getAll(),
			setAll: (values) => {
				try {
					values.forEach(({ name, value, options }) =>
						jar.set(name, value, options),
					);
				} catch {
					/* Server Component cookies are refreshed in proxy. */
				}
			},
		},
	});
}
export function appOrigin(request: Request) {
	const canonical =
		process.env.VERCEL_ENV === "preview"
			? null
			: canonicalOrigin(
					process.env.SAHD_APP_URL,
					process.env.NODE_ENV === "production",
				);
	if (process.env.NODE_ENV === "production" && canonical)
		return portalOrigin(new URL(request.url).origin, canonical);
	const host = request.headers.get("host");
	const parsed = new URL(request.url);
	if (
		process.env.NODE_ENV !== "production" &&
		host &&
		/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
	)
		return `http://${host}`;
	return parsed.origin;
}
export function validOrigin(request: Request) {
	const origin = request.headers.get("origin");
	return !!origin && origin === appOrigin(request);
}
