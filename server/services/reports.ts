import type { Member } from "../auth/member";
import { validFireDraft, fireReportText, fireTitle } from "@/lib/fire-report";
import { plasticText, validPlasticDraft } from "@/lib/plastic-report";
import type { ConsentLink, MedicalDraft } from "@/lib/medical-report";
import { ensure } from "../http/errors";
import { isUuid } from "../http/validate";
import type { Transaction } from "../db/member-session";
import { findConsentTokens } from "../models/consents";
import { listDirectory } from "../models/members";
import type { ReportKind, ReportRow, ReportValues } from "../models/reports";
import { withLinks, withoutLinks, type StoredFile } from "./files";

type Body = Record<string, unknown> | null;
type ReportRules = {
	bucket: string;
	/** Checks the submitted report and returns the columns to save. */
	prepare: (body: Body, tx: Transaction) => Promise<ReportValues> | ReportValues;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === "object" && !Array.isArray(value);
const isText = (value: unknown, max: number): value is string =>
	typeof value === "string" && !!value.trim() && value.length <= max;

function checkMedicalFields(body: Body): asserts body is Record<string, unknown> & {
	title: string;
	case_title: string;
	report_text: string;
	draft: MedicalDraft;
} {
	ensure(
		isRecord(body) &&
			isText(body.case_title, 2000) &&
			["minor", "major"].includes(body.category as string) &&
			isText(body.report_text, 100_000) &&
			isRecord(body.draft) &&
			isRecord(body.draft.fields) &&
			JSON.stringify(body.draft).length <= 100_000,
		400,
		"Data report tidak valid.",
	);
	ensure(
		isText(body.title, 2000) && ["paid", "unpaid"].includes(body.payment_status as string),
		400,
		"Title dan status payment tidak valid.",
	);
}

const validConsentLink = (link: ConsentLink) =>
	isUuid(link?.id) &&
	isUuid(link.token) &&
	typeof link.name === "string" &&
	link.name.length <= 200;

/** Linked consents must be well formed and still exist with the same share token. */
async function checkConsentLinks(tx: Transaction, links: ConsentLink[] | undefined) {
	if (links === undefined) return;
	ensure(
		Array.isArray(links) &&
			links.length <= 50 &&
			links.every(validConsentLink) &&
			new Set(links.map((link) => link.id)).size === links.length,
		400,
		"Link patient consent tidak valid.",
	);
	if (!links.length) return;
	const saved = await findConsentTokens(
		tx,
		links.map((link) => link.id),
	);
	const tokens = new Map(saved.map((consent) => [consent.id, consent.share_token]));
	ensure(
		links.every((link) => tokens.get(link.id) === link.token),
		400,
		"Patient consent tidak ditemukan atau sudah dihapus.",
	);
}

/** Names of the surgical team, taken from the directory and never from the submitted text. */
async function teamFields(tx: Transaction, draft: MedicalDraft) {
	const assistants = draft.assistantIds;
	ensure(isUuid(draft.doctorId), 400, "Pilih dokter yang menangani.");
	ensure(
		assistants === undefined ||
			(Array.isArray(assistants) &&
				assistants.length <= 100 &&
				assistants.every(isUuid) &&
				new Set(assistants).size === assistants.length),
		400,
		"Pilihan Assistant Operation tidak valid.",
	);
	const names = new Map(
		(await listDirectory(tx)).map((member) => [member.id, member.display_name]),
	);
	const surgeon = names.get(draft.doctorId);
	ensure(surgeon, 400, "Dokter tidak ditemukan.");
	ensure(
		(assistants ?? []).every((id) => names.has(id)),
		400,
		"Assistant Operation tidak ditemukan atau tidak aktif.",
	);
	return {
		"Head Operation (Surgeon)": surgeon,
		...(assistants && {
			"Assistant Operation": assistants.map((id) => names.get(id)).join("\n"),
		}),
	};
}

const savedFiles = (files: StoredFile[] | undefined) => withoutLinks(files ?? []);

const rules: Record<ReportKind, ReportRules> = {
	medical: {
		bucket: "radiology",
		async prepare(body, tx) {
			checkMedicalFields(body);
			const { draft } = body;
			await checkConsentLinks(tx, draft.consentLinks);
			const fields = { ...draft.fields, ...(await teamFields(tx, draft)) };
			return {
				title: body.title.trim(),
				payment_status: body.payment_status,
				case_title: body.case_title.trim(),
				category: body.category,
				report_text: body.report_text,
				draft: {
					...draft,
					fields,
					...(draft.attachments && { attachments: savedFiles(draft.attachments) }),
				},
			};
		},
	},
	fire: {
		bucket: "fire-attachments",
		prepare(body) {
			const draft = body?.draft;
			ensure(
				validFireDraft(draft),
				400,
				"Lengkapi field wajib dengan tanggal dan jumlah korban yang valid.",
			);
			return {
				title: fireTitle(draft),
				status: draft.status,
				report_text: fireReportText(draft),
				draft: { ...draft, attachments: savedFiles(draft.attachments) },
			};
		},
	},
	plastic: {
		bucket: "plastic-attachments",
		prepare(body) {
			const draft = body?.draft;
			ensure(
				validPlasticDraft(draft),
				400,
				"Isi nama pasien, kondisi, alasan, dan penulis laporan.",
			);
			return {
				title: `Plastic Surgery — ${draft.name.trim()}${draft.newPlayer ? " (NEW)" : ""}`,
				report_text: plasticText(draft),
				draft: {
					...draft,
					paymentStatus: draft.paymentStatus || "unpaid",
					attachments: savedFiles(draft.attachments),
				},
			};
		},
	},
};

export const prepareReport = (kind: ReportKind, body: Body, tx: Transaction) =>
	rules[kind].prepare(body, tx);

/** A full report with working file links. Older surgery reports keep one file in `draft.radiology`. */
export async function openReport(member: Member, kind: ReportKind, row: ReportRow) {
	const { bucket } = rules[kind];
	const files = (row.draft.attachments ?? []) as StoredFile[];
	const legacy = row.draft.radiology as StoredFile | undefined;
	const [attachments, [radiology]] = await Promise.all([
		withLinks(member.supabase, bucket, files),
		withLinks(member.supabase, bucket, legacy ? [legacy] : []),
	]);
	return {
		...row,
		draft: {
			...row.draft,
			...(row.draft.attachments ? { attachments } : {}),
			...(radiology && { radiology }),
		},
	};
}
