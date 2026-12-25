import { after } from "next/server";
import { documentText, validAnnouncement } from "@/lib/announcement";
import {
	validAnnouncementAttachments,
	type AnnouncementAttachment,
} from "@/lib/announcement-attachments";
import { validPoll } from "@/lib/announcement-poll";
import { dispatchAnnouncementPush } from "@/lib/announcement-push";
import type { Member } from "../auth/member";
import { invalidate, sharedRead } from "../cache/shared";
import { ensure, explain } from "../http/errors";
import { memberRoute } from "../http/route";
import { idSelection, isUuid, optionalId, readJson } from "../http/validate";
import {
	castVote,
	countVotes,
	createAnnouncement,
	listAnnouncements,
	trashAnnouncements,
	updateAnnouncement,
} from "../models/announcements";
import { signPaths, withLinks, withoutLinks } from "../services/files";

const BUCKET = "announcement-attachments";
const storedPaths = (row: { attachments: unknown }) =>
	((row.attachments ?? []) as AnnouncementAttachment[]).flatMap((file) => file.path ?? []);
const publishedAnnouncements = (member: Member) =>
	sharedRead(member, "announcements", "list", listAnnouncements);

export const read = memberRoute(
	{ failure: "Announcement gagal dimuat." },
	async ({ member }) => {
		const rows = await publishedAnnouncements(member);
		// Sign every file in one request; withLinks below then only reads those links.
		await signPaths(member.supabase, BUCKET, rows.flatMap(storedPaths));
		return {
			announcements: await Promise.all(
				rows.map(async (row) => ({
					...row,
					attachments: await withLinks(
						member.supabase,
						BUCKET,
						(row.attachments ?? []) as AnnouncementAttachment[],
					),
				})),
			),
		};
	},
);

export const save = memberRoute(
	{ failure: "Announcement gagal disimpan.", can: "announcementWrite" },
	async ({ request, member }) => {
		const body = await readJson(request);
		const attachments = body?.attachments ?? [];
		ensure(
			validAnnouncement(body) && validAnnouncementAttachments(attachments),
			400,
			"Isi judul announcement dan periksa format konten.",
		);
		const id = optionalId((body as { id?: unknown }).id, "Announcement tidak valid.");
		const values = {
			title: body.title.trim(),
			subtitle: body.subtitle.trim(),
			body_json: body.body,
			body_text: documentText(body.body),
			attachments: withoutLinks(attachments),
		};
		const announcement = await explain(
			member.db((tx) =>
				id ? updateAnnouncement(tx, id, values) : createAnnouncement(tx, values, member.id),
			),
			{
				"Voting that has responses cannot be edited or removed": [
					403,
					"Voting yang sudah memiliki suara tidak dapat diubah atau dihapus.",
				],
			},
			[403, "Announcement gagal disimpan. Coba kembali."],
		);
		ensure(announcement, 404, "Announcement tidak ditemukan atau sudah dihapus.");
		invalidate("announcements");
		if (!id) after(() => dispatchAnnouncementPush());
		return { announcement };
	},
);

type Change = (member: Member, body: Record<string, unknown>) => Promise<unknown>;
const pin: Change = async (member, { id, pinned }) => {
	ensure(isUuid(id) && typeof pinned === "boolean", 400, "Pilihan pin tidak valid.");
	const announcement = await member.db((tx) => updateAnnouncement(tx, id, { is_pinned: pinned }));
	ensure(announcement, 404, "Announcement tidak ditemukan atau sudah dihapus.");
	return { announcement: { id: announcement.id, is_pinned: announcement.is_pinned } };
};
const moveToTrash: Change = async (member, body) => {
	const ids = idSelection(body);
	await explain(
		member.db((tx) => trashAnnouncements(tx, ids)),
		{},
		[403, "Announcement gagal dihapus. Silakan coba kembali."],
	);
	return { ok: true };
};

export const change = memberRoute(
	{ failure: "Perubahan announcement gagal disimpan.", can: "announcementWrite" },
	async ({ request, member }) => {
		const body = (await readJson(request)) ?? {};
		const result = await (body.action === "pin" ? pin : moveToTrash)(member, body);
		invalidate("announcements");
		return result;
	},
);

type PollNode = { type: string; attrs?: { id?: string } };
const votingClosed = (closesAt: string) => Date.now() >= Date.parse(closesAt);

export const readVotes = memberRoute(
	{ failure: "Voting gagal dimuat." },
	async ({ request, member }) => {
		const params = new URL(request.url).searchParams;
		const id = params.get("announcement");
		const pollId = params.get("poll");
		ensure(isUuid(id) && isUuid(pollId), 400, "Voting tidak valid.");
		const announcement = (await publishedAnnouncements(member)).find((row) => row.id === id);
		const nodes = (announcement?.body_json as { content?: PollNode[] } | null)?.content ?? [];
		const poll = nodes.find((node) => node.type === "poll" && node.attrs?.id === pollId)?.attrs;
		ensure(validPoll(poll), 404, "Voting tidak ditemukan.");
		const votes = await member.db((tx) => countVotes(tx, id, pollId, member.id));
		const counts = new Map(votes.map((vote) => [vote.option, vote.votes]));
		return {
			counts: poll.options.map((_, option) => counts.get(option) ?? 0),
			selected: votes.find((vote) => vote.mine)?.option ?? null,
			total: votes.reduce((sum, vote) => sum + vote.votes, 0),
			closed: votingClosed(poll.closesAt),
		};
	},
);

export const vote = memberRoute(
	{ failure: "Vote gagal disimpan." },
	async ({ request, member }) => {
		const body = await readJson(request);
		const { announcement, poll, option } = body ?? {};
		ensure(
			isUuid(announcement) && isUuid(poll) && Number.isInteger(option),
			400,
			"Pilihan voting tidak valid.",
		);
		await explain(
			member.db((tx) => castVote(tx, announcement, poll, option)),
			{},
			[400, "Vote gagal: voting sudah berakhir atau pilihan tidak valid."],
		);
		return { ok: true };
	},
);
