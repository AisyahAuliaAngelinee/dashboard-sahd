import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { Transaction } from "../db/member-session";
import { fireReports, medicalReports, plasticReports } from "../db/schema";
import { uuidArray } from "./sql";

export type ReportKind = "medical" | "fire" | "plastic";
type ReportTable = typeof medicalReports | typeof fireReports | typeof plasticReports;

const m = medicalReports.draft;
const f = fireReports.draft;
const p = plasticReports.draft;

/**
 * What differs between report kinds. `row` holds the columns of the saved-report table without the full
 * document: the browser loads that only when a report is opened.
 */
const kinds = {
	medical: {
		table: medicalReports,
		trash: "trash_medical_reports",
		row: {
			title: medicalReports.title,
			case_title: medicalReports.case_title,
			category: medicalReports.category,
			payment_status: medicalReports.payment_status,
			draft: sql<unknown>`jsonb_build_object('title', ${m}->'title', 'fields', jsonb_build_object('Patient Name', ${m}->'fields'->'Patient Name', 'Head Operation (Surgeon)', ${m}->'fields'->'Head Operation (Surgeon)'))`,
		},
	},
	fire: {
		table: fireReports,
		trash: "trash_fire_reports",
		row: {
			title: fireReports.title,
			status: fireReports.status,
			draft: sql<unknown>`jsonb_build_object('location', ${f}->'location')`,
		},
	},
	plastic: {
		table: plasticReports,
		trash: "trash_plastic_reports",
		row: {
			title: plasticReports.title,
			draft: sql<unknown>`jsonb_build_object('newPlayer', ${p}->'newPlayer', 'paymentStatus', ${p}->'paymentStatus')`,
		},
	},
} as const;

const newestFirst = (table: ReportTable) => [desc(table.created_at), desc(table.id)];

export type ReportListRow = {
	id: string;
	title: string;
	created_by: string;
	created_by_name: string;
	created_at: string;
	draft: unknown;
} & Record<string, unknown>;

export async function listReports(tx: Transaction, kind: ReportKind) {
	const table = kinds[kind].table as typeof medicalReports;
	const rows = await tx
		.select({
			id: table.id,
			created_by: table.created_by,
			created_by_name: table.created_by_name,
			created_at: table.created_at,
			...(kinds[kind].row as (typeof kinds)["medical"]["row"]),
		})
		.from(table)
		.where(isNull(table.deleted_at))
		.orderBy(...newestFirst(table));
	return rows as ReportListRow[];
}

/** Dashboard summaries: only what the counts and the member performance chart need. */
export const summarizeMedical = (tx: Transaction) =>
	tx
		.select({
			id: medicalReports.id,
			created_by: medicalReports.created_by,
			created_at: medicalReports.created_at,
			category: medicalReports.category,
			doctor_id: sql<string | null>`${m}->>'doctorId'`,
			doctor_name: sql<string | null>`${m}->'fields'->>'Head Operation (Surgeon)'`,
			assistant_ids: sql<unknown>`${m}->'assistantIds'`,
			assistant_names: sql<string | null>`${m}->'fields'->>'Assistant Operation'`,
		})
		.from(medicalReports)
		.where(isNull(medicalReports.deleted_at))
		.orderBy(medicalReports.id);
export const summarizeFire = (tx: Transaction) =>
	tx
		.select({
			id: fireReports.id,
			created_by: fireReports.created_by,
			created_at: fireReports.created_at,
			status: fireReports.status,
			commander_id: sql<string | null>`${f}->>'commanderId'`,
			personnel: sql<unknown>`${f}->'personnel'`,
		})
		.from(fireReports)
		.where(isNull(fireReports.deleted_at))
		.orderBy(fireReports.id);
export const summarizePlastic = (tx: Transaction) =>
	tx
		.select({
			id: plasticReports.id,
			created_by: plasticReports.created_by,
			created_at: plasticReports.created_at,
		})
		.from(plasticReports)
		.where(isNull(plasticReports.deleted_at))
		.orderBy(plasticReports.id);

export type ReportRow = { id: string; draft: Record<string, unknown> } & Record<string, unknown>;

export async function findReport(tx: Transaction, kind: ReportKind, id: string) {
	const table = kinds[kind].table as typeof medicalReports;
	const [row] = await tx
		.select()
		.from(table)
		.where(and(eq(table.id, id), isNull(table.deleted_at)));
	return row as ReportRow | undefined;
}

export type ReportValues = { title: string; draft: unknown; report_text: string } & Record<
	string,
	unknown
>;

/** Updates the report when `id` is given, otherwise creates it for `author`. Undefined when `id` is not editable. */
export async function saveReport(
	tx: Transaction,
	kind: ReportKind,
	id: string | undefined,
	values: ReportValues,
	author: { id: string; name: string },
) {
	// All three tables share these columns; the kind-specific ones come validated from the report service.
	const table = kinds[kind].table as typeof medicalReports;
	const content = values as typeof medicalReports.$inferInsert;
	const [row] = id
		? await tx
				.update(table)
				.set({ ...content, updated_at: new Date().toISOString() })
				.where(and(eq(table.id, id), isNull(table.deleted_at)))
				.returning()
		: await tx
				.insert(table)
				.values({ ...content, created_by: author.id, created_by_name: author.name })
				.returning();
	return row as ReportRow | undefined;
}

export const trashReports = (tx: Transaction, kind: ReportKind, ids: string[]) =>
	tx.execute(sql`select public.${sql.identifier(kinds[kind].trash)}(${uuidArray(ids)})`);
