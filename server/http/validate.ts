import { ensure } from "./errors";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string =>
	typeof value === "string" && UUID.test(value);

/** A selection of 1–1000 different row IDs. */
export function idSelection(body: unknown, message = "Pilihan tidak valid."): string[] {
	const ids = (body as { ids?: unknown } | null)?.ids;
	ensure(
		Array.isArray(ids) &&
			ids.length > 0 &&
			ids.length <= 1000 &&
			ids.every(isUuid) &&
			new Set(ids).size === ids.length,
		400,
		message,
	);
	return ids;
}

/** An optional ID: absent for a new row, a valid UUID when editing one. */
export function optionalId(value: unknown, message: string): string | undefined {
	ensure(!value || isUuid(value), 400, message);
	return value ? (value as string) : undefined;
}

export const readJson = (request: Request) => request.json().catch(() => null);
