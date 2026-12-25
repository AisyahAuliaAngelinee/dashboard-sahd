import { validTrashRequest, type TrashKind } from "@/lib/trash";
import { invalidate, type SharedTag } from "../cache/shared";
import { ensure, explain } from "../http/errors";
import { memberRoute } from "../http/route";
import { readJson } from "../http/validate";
import { listTrash, manageTrash } from "../models/trash";

/** Shared cache to refresh when a row of this kind is restored. */
const cachedAs: Partial<Record<TrashKind, SharedTag>> = {
	medical_report: "medical-reports",
	fire_report: "fire-reports",
	plastic_report: "plastic-reports",
	patient_consent: "consents",
	announcement: "announcements",
};

export const list = memberRoute({ failure: "Trash gagal dimuat." }, async ({ member }) => ({
	items: await member.db(listTrash),
}));

export const manage = memberRoute(
	{ failure: "Tindakan gagal. Coba kembali." },
	async ({ request, member }) => {
		const body = await readJson(request);
		ensure(validTrashRequest(body), 400, "Pilihan tidak valid.");
		await explain(
			member.db((tx) => manageTrash(tx, body.action, body.items)),
			{},
			[403, "Tindakan gagal. Data mungkin kedaluwarsa, berubah, atau bukan milik Anda."],
		);
		invalidate(...new Set(body.items.flatMap((item) => cachedAs[item.kind] ?? [])));
		return { ok: true };
	},
);
