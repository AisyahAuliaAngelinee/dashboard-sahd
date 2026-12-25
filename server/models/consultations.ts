import { desc, eq, sql } from "drizzle-orm";
import type { Transaction } from "../db/member-session";
import { civilianConsultations as rooms, consultationMessages as messages } from "../db/schema";
import { rowsOf } from "./sql";

/** RLS returns only consultations the member is a recipient of. */
export const listConsultations = (tx: Transaction) =>
	tx.select().from(rooms).orderBy(desc(rooms.created_at), rooms.id);

/** Undefined when the consultation does not exist or belongs to another doctor. */
export async function findConversation(tx: Transaction, id: string) {
	const [[room], recent] = await Promise.all([
		tx
			.select({
				completedAt: rooms.completed_at,
				historyDeleteAt: rooms.history_delete_at,
				historyDeletedAt: rooms.history_deleted_at,
			})
			.from(rooms)
			.where(eq(rooms.id, id)),
		tx
			.select({
				id: messages.id,
				body: messages.body,
				sender: messages.sender_kind,
				createdAt: messages.created_at,
			})
			.from(messages)
			.where(eq(messages.consultation_id, id))
			.orderBy(desc(messages.created_at), desc(messages.id))
			.limit(500),
	]);
	return room && { ...room, messages: recent.reverse() };
}

export const sendMessage = (tx: Transaction, id: string, body: string) =>
	tx.execute(sql`select public.send_consultation_message(${id}::uuid, ${body})`);

export async function completeConsultation(tx: Transaction, id: string) {
	const [row] = await rowsOf<{ result: unknown }>(
		tx,
		sql`select public.complete_civilian_consultation(${id}::uuid) as result`,
	);
	return row?.result;
}
