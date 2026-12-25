import "server-only";
import { permissions } from "@/lib/access-policy";
import { validOrigin } from "@/lib/supabase/server";
import { currentMember, type Member } from "../auth/member";
import { DatabaseNotConfigured } from "../db/client";
import { databaseMessage, ensure, HttpError } from "./errors";

type Permission = keyof ReturnType<typeof permissions>;
type Options = {
	/** Shown when something unexpected fails, for example the database is unreachable. */
	failure: string;
	/** Permission the member needs. */
	can?: Permission;
	headers?: HeadersInit;
};
type Handler = (context: { request: Request; member: Member }) => Promise<unknown>;

const READ_METHODS = new Set(["GET", "HEAD"]);

function errorResponse(error: unknown, { failure, headers }: Options) {
	if (error instanceof HttpError)
		return Response.json({ error: error.message }, { status: error.status, headers });
	if (error instanceof DatabaseNotConfigured)
		return Response.json({ error: error.message }, { status: 503, headers });
	// Never log the error itself: Drizzle puts the query parameters (patient data) in its message.
	console.error("API failure:", databaseMessage(error) || (error as Error)?.name);
	return Response.json({ error: failure }, { status: 500, headers });
}

/**
 * Wraps a controller action for signed-in members: origin check on writes, login, permission and error
 * handling live here once. The action returns plain data, or a Response when it needs a specific status.
 */
export function memberRoute(options: Options, handler: Handler) {
	return async (request: Request): Promise<Response> => {
		try {
			ensure(
				READ_METHODS.has(request.method) || validOrigin(request),
				403,
				"Origin tidak valid.",
			);
			const member = await currentMember();
			ensure(member, 401, "Sesi berakhir. Silakan login kembali.");
			ensure(
				!options.can || permissions(member.profile)[options.can],
				403,
				"Akses anggota aktif diperlukan.",
			);
			const result = await handler({ request, member });
			return result instanceof Response
				? result
				: Response.json(result, { headers: options.headers });
		} catch (error) {
			return errorResponse(error, options);
		}
	};
}
