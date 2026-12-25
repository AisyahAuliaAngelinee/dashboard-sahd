import { and, desc, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import type { Transaction } from "../db/member-session";
import { announcements, announcementVotes, newAnnouncements } from "../db/schema";
import { uuidArray } from "./sql";

const published = and(eq(announcements.status, "published"), isNull(announcements.deleted_at));

/** Pinned first, then newest. */
export const listAnnouncements = (tx: Transaction) =>
	tx
		.select()
		.from(announcements)
		.where(published)
		.orderBy(desc(announcements.is_pinned), desc(announcements.created_at));

export type AnnouncementValues = {
	title: string;
	subtitle: string;
	body_json: unknown;
	body_text: string;
	attachments: unknown[];
};

export async function createAnnouncement(tx: Transaction, values: AnnouncementValues, author: string) {
	const [row] = await tx
		.insert(newAnnouncements)
		.values({
			...values,
			status: "published",
			created_by: author,
			published_at: new Date().toISOString(),
		})
		.returning(getTableColumns(announcements));
	return row;
}

export async function updateAnnouncement(
	tx: Transaction,
	id: string,
	values: Partial<AnnouncementValues> | { is_pinned: boolean },
) {
	const [row] = await tx
		.update(announcements)
		.set(values)
		.where(and(eq(announcements.id, id), isNull(announcements.deleted_at)))
		.returning();
	return row;
}

export const trashAnnouncements = (tx: Transaction, ids: string[]) =>
	tx.execute(sql`select public.trash_announcements(${uuidArray(ids)})`);

/** Vote totals per option, and the caller's own choice. */
export const countVotes = (tx: Transaction, announcementId: string, pollId: string, userId: string) =>
	tx
		.select({
			option: announcementVotes.option_index,
			votes: sql<number>`count(*)::int`,
			mine: sql<boolean>`bool_or(${announcementVotes.user_id} = ${userId})`,
		})
		.from(announcementVotes)
		.where(
			and(
				eq(announcementVotes.announcement_id, announcementId),
				eq(announcementVotes.poll_id, pollId),
			),
		)
		.groupBy(announcementVotes.option_index);

export const castVote = (tx: Transaction, announcementId: string, pollId: string, option: number) =>
	tx.execute(
		sql`select public.cast_announcement_vote(${announcementId}::uuid, ${pollId}::uuid, ${option}::int)`,
	);
