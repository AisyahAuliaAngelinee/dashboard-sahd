import { broadcastConsultationChange, consultationRealtimeTopic } from "@/lib/consultation-realtime";
import { ensure, explain } from "../http/errors";
import { memberRoute } from "../http/route";
import { isUuid } from "../http/validate";
import {
	completeConsultation,
	findConversation,
	listConsultations,
	sendMessage,
} from "../models/consultations";

const headers = { "Cache-Control": "no-store" };

/** Reads a small JSON body, refusing oversized input before parsing it. */
async function readLimited(request: Request, limit: number): Promise<Record<string, unknown>> {
	const raw = await request.text();
	ensure(raw.length <= limit, 413, "Pesan terlalu panjang.");
	try {
		return JSON.parse(raw) ?? {};
	} catch {
		return {};
	}
}

export const list = memberRoute(
	{ failure: "Konsultasi gagal dimuat.", headers },
	async ({ member }) => ({ consultations: await member.db(listConsultations) }),
);

const expired = (date: string | null) => !!date && Date.parse(date) <= Date.now();

export const readChat = memberRoute(
	{ failure: "Chat belum tersedia.", headers },
	async ({ request, member }) => {
		const id = new URL(request.url).searchParams.get("id");
		ensure(isUuid(id), 400, "ID tidak valid.");
		const chat = await member.db((tx) => findConversation(tx, id));
		ensure(chat, 404, "Percakapan tidak tersedia.");
		const historyPurged = !!chat.historyDeletedAt || expired(chat.historyDeleteAt);
		return {
			status: chat.completedAt ? "completed" : "open",
			completedAt: chat.completedAt,
			historyDeleteAt: chat.historyDeleteAt,
			historyPurged,
			realtimeTopic: consultationRealtimeTopic(id),
			messages: historyPurged ? [] : chat.messages,
		};
	},
);

export const send = memberRoute(
	{ failure: "Pesan gagal dikirim.", headers },
	async ({ request, member }) => {
		const { id, body } = await readLimited(request, 12_000);
		ensure(
			isUuid(id) && typeof body === "string" && !!body.trim() && body.length <= 2000,
			400,
			"Pesan tidak valid.",
		);
		await explain(
			member.db((tx) => sendMessage(tx, id, body.trim())),
			{ "Rate limit exceeded": [429, "Terlalu banyak pesan. Tunggu satu menit."] },
			[403, "Pesan gagal dikirim atau akses ditolak."],
		);
		await broadcastConsultationChange(id);
		return Response.json({ ok: true }, { status: 201, headers });
	},
);

export const complete = memberRoute(
	{ failure: "Konsultasi gagal diselesaikan.", headers },
	async ({ request, member }) => {
		const { id, action } = await readLimited(request, 1000);
		ensure(isUuid(id) && action === "complete", 400, "Permintaan tidak valid.");
		const result = await explain(
			member.db((tx) => completeConsultation(tx, id)),
			{},
			[403, "Konsultasi gagal diselesaikan atau akses ditolak."],
		);
		await broadcastConsultationChange(id);
		return result;
	},
);
