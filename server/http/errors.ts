/** An error whose message is safe to show to the member. */
export class HttpError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
	}
}

/** Guard clause: `ensure(row, 404, "...")` replaces `if (!row) return Response.json(...)`. */
export function ensure(
	condition: unknown,
	status: number,
	message: string,
): asserts condition {
	if (!condition) throw new HttpError(status, message);
}

/** Message raised by Postgres. Drizzle wraps it in an error whose own message contains the query and its data. */
export function databaseMessage(error: unknown): string {
	const cause = error instanceof Error ? error.cause : undefined;
	return cause instanceof Error ? cause.message : "";
}

/** Runs a database action and turns a known Postgres message into a readable HttpError. */
export async function explain<T>(
	action: Promise<T>,
	known: Record<string, [status: number, message: string]>,
	fallback: [status: number, message: string],
): Promise<T> {
	try {
		return await action;
	} catch (error) {
		if (error instanceof HttpError) throw error;
		const [status, message] = known[databaseMessage(error)] ?? fallback;
		throw new HttpError(status, message);
	}
}
