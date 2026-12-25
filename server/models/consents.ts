import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Consent } from "@/lib/consent";
import type { Transaction } from "../db/member-session";
import { patientConsents } from "../db/schema";
import { jsonParam, rowsOf, uuidArray } from "./sql";

const active = isNull(patientConsents.deleted_at);

export const listConsents = (tx: Transaction) =>
	tx
		.select({
			id: patientConsents.id,
			created_by: patientConsents.created_by,
			created_by_name: patientConsents.created_by_name,
			created_at: patientConsents.created_at,
			share_token: patientConsents.share_token,
			data: patientConsents.data,
		})
		.from(patientConsents)
		.where(active)
		.orderBy(desc(patientConsents.created_at), desc(patientConsents.id));

export const findConsentTokens = (tx: Transaction, ids: string[]) =>
	tx
		.select({ id: patientConsents.id, share_token: patientConsents.share_token })
		.from(patientConsents)
		.where(and(inArray(patientConsents.id, ids), active));

export async function saveConsent(
	tx: Transaction,
	id: string | undefined,
	data: Consent,
	author: { id: string; name: string },
) {
	const [row] = id
		? await tx
				.update(patientConsents)
				.set({ data, updated_at: new Date().toISOString() })
				.where(and(eq(patientConsents.id, id), active))
				.returning()
		: await tx
				.insert(patientConsents)
				.values({ data, created_by: author.id, created_by_name: author.name })
				.returning();
	return row;
}

/** Creates the consent and links it to a saved surgery report in one step. */
export async function createReportConsent(tx: Transaction, data: Consent, reportId: string) {
	const [created] = await rowsOf<{ id: string }>(
		tx,
		sql`select id from public.create_report_consent(${jsonParam(data)}, ${reportId}::uuid)`,
	);
	const [row] = await tx.select().from(patientConsents).where(eq(patientConsents.id, created.id));
	return row;
}

export const trashConsents = (tx: Transaction, ids: string[]) =>
	tx.execute(sql`select public.trash_patient_consents(${uuidArray(ids)})`);
