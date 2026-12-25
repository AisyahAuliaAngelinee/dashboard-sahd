import { sql, type SQL } from "drizzle-orm";
import type { Transaction } from "../db/member-session";

// Drizzle expands a plain array to a value list, so array parameters are built explicitly.
const array = (values: string[], type: "uuid" | "text") =>
	sql`array[${sql.join(
		values.map((value) => sql`${value}`),
		sql`, `,
	)}]::${sql.raw(type)}[]`;
export const uuidArray = (values: string[]) => array(values, "uuid");
export const textArray = (values: string[]) => array(values, "text");
export const jsonParam = (value: unknown) => sql`${JSON.stringify(value)}::jsonb`;

/** Rows of a raw statement. postgres.js returns an array, PGlite an object with `rows`. */
export async function rowsOf<T>(tx: Transaction, query: SQL): Promise<T[]> {
	const result = (await tx.execute(query)) as unknown;
	return Array.isArray(result) ? [...result] : (result as { rows: T[] }).rows;
}
