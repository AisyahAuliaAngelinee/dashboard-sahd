import { validConsent } from "@/lib/consent";
import { invalidate, sharedRead } from "../cache/shared";
import { ensure, explain } from "../http/errors";
import { memberRoute } from "../http/route";
import { idSelection, isUuid, optionalId, readJson } from "../http/validate";
import { createReportConsent, listConsents, saveConsent, trashConsents } from "../models/consents";

export const read = memberRoute(
	{ failure: "Patient consent gagal dimuat." },
	async ({ member }) => ({
		consents: await sharedRead(member, "consents", "list", listConsents),
	}),
);

export const save = memberRoute(
	{ failure: "Consent gagal disimpan.", can: "consentWrite" },
	async ({ request, member }) => {
		const body = await readJson(request);
		const data = body?.data;
		ensure(validConsent(data), 400, "Lengkapi field wajib dan tanda tangan.");
		const id = optionalId(body.id, "Consent tidak valid.");
		const reportId: unknown = body.reportId;
		if (!reportId) {
			const consent = await member.db((tx) => saveConsent(tx, id, data, member.profile));
			ensure(consent, 404, "Consent tidak ditemukan atau sudah dihapus.");
			invalidate("consents");
			return { consent };
		}
		ensure(!id && isUuid(reportId), 400, "Report tidak valid.");
		const consent = await explain(
			member.db((tx) => createReportConsent(tx, data, reportId)),
			{},
			[400, "Consent dan link report gagal disimpan. Periksa report yang dipilih."],
		);
		invalidate("consents", "medical-reports");
		return { consent };
	},
);

export const trash = memberRoute(
	{ failure: "Consent gagal dihapus.", can: "consentWrite" },
	async ({ request, member }) => {
		const ids = idSelection(await readJson(request));
		await explain(
			member.db((tx) => trashConsents(tx, ids)),
			{},
			[403, "Consent gagal dihapus. Data mungkin sudah berubah."],
		);
		invalidate("consents");
		return { ok: true };
	},
);
