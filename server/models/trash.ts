import { sql } from "drizzle-orm";
import type { TrashKind, TrashRow } from "@/lib/trash";
import type { Transaction } from "../db/member-session";
import { jsonParam, rowsOf } from "./sql";

const iso = (value: unknown) => new Date(value as string).toISOString();

/** Deleted rows the member may manage: their own, or everyone's for a Superadmin. */
export async function listTrash(tx: Transaction): Promise<TrashRow[]> {
	const rows = await rowsOf<TrashRow>(tx, sql`select * from public.list_trash()`);
	return rows.map((row) => ({
		...row,
		deleted_at: iso(row.deleted_at),
		purge_after: iso(row.purge_after),
	}));
}

export const manageTrash = (
	tx: Transaction,
	action: "restore" | "delete",
	items: { id: string; kind: TrashKind }[],
) => tx.execute(sql`select public.manage_trash(${action}, ${jsonParam(items)})`);

/** Quota for the Case Assistant; raises when it is used up. */
export const reserveSuggestion = (tx: Transaction) =>
	tx.execute(sql`select public.reserve_report_suggestion()`);
