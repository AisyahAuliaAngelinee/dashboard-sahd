import type { MedicalDraft } from "./medical-report";
export const assistantFields = [
	"Anamnesis",
	"Physical Examination",
	"Radiology Examination",
	"Type of Anesthesia",
	"Anesthetic Medications",
	"Supportive Medications",
	"Anesthesia",
	"Preoperative Preparation",
	"Operative Procedure",
	"Postoperative Management",
	"Before Surgery — BP",
	"Before Surgery — HR",
	"Before Surgery — RR",
	"Before Surgery — Temperature",
	"Before Surgery — SpO₂",
	"Before Surgery — GCS",
	"Preoperative Status",
	"After Surgery — BP",
	"After Surgery — HR",
	"After Surgery — RR",
	"After Surgery — Temperature",
	"After Surgery — SpO₂",
	"After Surgery — GCS",
	"Postoperative Status",
	"Follow Up Care",
	"Status",
];
export type CaseResult = {
	title: string;
	category: "minor" | "major";
	fields: Record<string, string>;
	instruments: string[];
	roleplay: string[];
	discharge: string[];
	assumptions: string[];
};
export function formatRpGcs(value: string) {
	const eye = value.match(/(?:Eye|E)\s*[:=]?\s*([1-4])\b/i),
		verbal = value.match(/(?:Verbal|V)\s*[:=]?\s*([1-5])\b/i),
		motor = value.match(/(?:Motorik|Motor|M)\s*[:=]?\s*([1-6])\b/i);
	if (!eye || !verbal || !motor) return value;
	const e = Number(eye[1]),
		v = Number(verbal[1]),
		m = Number(motor[1]),
		total = e + v + m;
	const awareness =
		total === 3
			? "Coma"
			: total === 4
				? "Semi-coma"
				: total <= 6
					? "Sopor"
					: total <= 9
						? "Somnolen"
						: total <= 11
							? "Delirium"
							: total <= 13
								? "Apatis"
								: "Composmentis";
	return `Eye: E${e} | Verbal: V${v} | Motorik: M${m} = ${total}/15 — ${awareness}`;
}
export function normalizeRpVitals(key: string, value: string) {
	if (
		!key.startsWith("Before Surgery — ") &&
		!key.startsWith("After Surgery — ")
	)
		return value;
	const clean = value
		.replace(/\(\s*simulated\s*\)/gi, "")
		.replace(/\bsimulated\s*:?\s*/gi, "")
		.trim();
	return key.endsWith(" — GCS") ? formatRpGcs(clean) : clean;
}
export function parseCaseResult(text: string): CaseResult {
	const d = JSON.parse(text);
	if (
		!d ||
		typeof d.title !== "string" ||
		!d.title.trim() ||
		d.title.length > 200 ||
		!["minor", "major"].includes(d.category) ||
		!d.fields ||
		typeof d.fields !== "object"
	)
		throw new Error("Format hasil assistant tidak valid.");
	const fields: Record<string, string> = {};
	for (const key of assistantFields) {
		if (typeof d.fields[key] !== "string" || d.fields[key].length > 5000)
			throw new Error("Field assistant tidak lengkap.");
		fields[key] = normalizeRpVitals(key, d.fields[key]);
	}
	if (!["general", "local", ""].includes(fields["Type of Anesthesia"]))
		throw new Error("Jenis anestesi tidak valid.");
	for (const key of ["instruments", "roleplay", "discharge", "assumptions"])
		if (
			!Array.isArray(d[key]) ||
			d[key].length > 60 ||
			d[key].some((v: unknown) => typeof v !== "string" || v.length > 2000)
		)
			throw new Error("Daftar assistant tidak valid.");
	return { ...d, fields };
}
export type AssistantTransfer = { caseText: string; result: CaseResult };
export function applyAssistant(
	draft: MedicalDraft,
	transfer: AssistantTransfer,
): MedicalDraft {
	return {
		...draft,
		caseText: transfer.caseText,
		title: transfer.result.title,
		category: transfer.result.category,
		fields: {
			...draft.fields,
			...transfer.result.fields,
			"Follow Up Care": [
				transfer.result.fields["Follow Up Care"],
				...transfer.result.discharge
					.filter(
						(item) => !transfer.result.fields["Follow Up Care"].includes(item),
					)
					.map((item) => `- ${item}`),
			]
				.filter(Boolean)
				.join("\n\n"),
		},
		richFields: {},
		preview: "",
		previewHtml: undefined,
	};
}
