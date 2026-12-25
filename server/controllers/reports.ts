import { invalidate, sharedRead, type SharedTag } from "../cache/shared";
import { ensure, explain } from "../http/errors";
import { memberRoute } from "../http/route";
import { idSelection, isUuid, optionalId, readJson } from "../http/validate";
import { findReport, listReports, saveReport, trashReports, type ReportKind } from "../models/reports";
import { openReport, prepareReport } from "../services/reports";

const NOT_FOUND = "Report tidak ditemukan atau sudah dihapus.";

/** GET (list, or one report with ?id=), POST (create or edit) and PATCH (move to Trash) for one report kind. */
export function reportController(kind: ReportKind) {
	const can = kind === "fire" ? "fireWrite" : "medicalWrite";
	const tag: SharedTag = `${kind}-reports`;
	return {
		read: memberRoute({ failure: "Report gagal dimuat." }, async ({ request, member }) => {
			const id = new URL(request.url).searchParams.get("id");
			if (id === null)
				return {
					reports: await sharedRead(member, tag, "list", (tx) => listReports(tx, kind)),
				};
			ensure(isUuid(id), 400, "ID report tidak valid.");
			const row = await member.db((tx) => findReport(tx, kind, id));
			ensure(row, 404, NOT_FOUND);
			return { report: await openReport(member, kind, row) };
		}),

		save: memberRoute({ failure: "Report gagal disimpan.", can }, async ({ request, member }) => {
			const body = await readJson(request);
			const id = optionalId(body?.id, "Data report tidak valid.");
			const row = await member.db(async (tx) =>
				saveReport(tx, kind, id, await prepareReport(kind, body, tx), member.profile),
			);
			ensure(row, 404, NOT_FOUND);
			invalidate(tag);
			return { report: await openReport(member, kind, row) };
		}),

		trash: memberRoute(
			{ failure: "Report gagal dipindahkan ke Trash.", can },
			async ({ request, member }) => {
				const ids = idSelection(await readJson(request), "Pilihan report tidak valid.");
				await explain(
					member.db((tx) => trashReports(tx, kind, ids)),
					{},
					[403, "Report gagal dipindahkan ke Trash. Data mungkin sudah berubah."],
				);
				invalidate(tag);
				return { ok: true };
			},
		),
	};
}
