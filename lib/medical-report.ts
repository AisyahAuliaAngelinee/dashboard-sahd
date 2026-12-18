export const patientFields = [
	"Patient Name",
	"Date of Birth",
	"Contact Person",
	"Age",
	"Gender",
	"Blood Type",
	"Weight",
	"Job / Occupation",
];
export const sections = [
	{ title: "ANAMNESIS", fields: ["Anamnesis"] },
	{
		title: "DEBRIEF",
		fields: ["Physical Examination", "Radiology Examination"],
	},
	{
		title: "ANESTHESIA & MEDICATION",
		fields: [
			"Type of Anesthesia",
			"Anesthetic Medications",
			"Supportive Medications",
			"Anesthesia",
		],
	},
	{
		title: "TREATMENT",
		fields: [
			"Preoperative Preparation",
			"Operative Procedure",
			"Postoperative Management",
		],
	},
	{
		title: "MONITORING",
		fields: [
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
		],
	},
	{ title: "FOLLOW UP CARE", fields: ["Follow Up Care", "Status"] },
];
export type ConsentLink = { id: string; token: string; name: string };
export type MedicalDraft = {
	assistantIds?: string[];
	template?: string;
	doctorId?: string;
	consentLinks?: ConsentLink[];
	/** True once the user removed or added a consent by hand; automatic name matching then stops. */
	consentManual?: boolean;
	caseText: string;
	caseHtml?: string;
	richFields?: Record<string, string>;
	previewHtml?: string;
	title?: string;
	paymentStatus?: "paid" | "unpaid";
	/** How a paid report was settled; shown in the payment note point. */
	paymentMethod?: "cash" | "bank";
	/** Extra note points after the payment point. */
	notes?: string[];
	category: "minor" | "major";
	fields: Record<string, string>;
	times: Record<string, string>;
	preview: string;
	attachments?: { path?: string; url?: string; name: string; kind?: 'image' | 'file' | 'link' }[];
	radiology?: { path: string; url?: string; modality: string };
};
export const MAX_MEDICAL_NOTES = 20;
/** The payment note point: "Unpaid", or "Paid (Cash)" / "Paid (Bank)". */
export function paymentNote(draft: Pick<MedicalDraft, "paymentStatus" | "paymentMethod">) {
	return draft.paymentStatus === "paid" ? `Paid (${draft.paymentMethod === "bank" ? "Bank" : "Cash"})` : "Unpaid";
}
/** Note points in output order: payment first, then the extra points. */
export function medicalNotePoints(draft: MedicalDraft) {
	return [paymentNote(draft), ...(draft.notes || []).map((v) => v.trim()).filter(Boolean)];
}
const PAYMENT_LINE = /^- (?:Paid(?: \((?:Cash|Bank)\))?|Unpaid)$/;
/**
 * Keeps the payment point of an already generated (and maybe hand-edited) preview in step with the
 * payment toggle, without regenerating the rest of the report.
 */
export function syncPaymentNote(draft: MedicalDraft): MedicalDraft {
	const line = `- ${paymentNote(draft)}`;
	const lines = draft.preview.split("\n");
	const index = lines.findIndex((l) => PAYMENT_LINE.test(l.trim()));
	if (index < 0) return draft;
	const old = lines[index].trim();
	lines[index] = line;
	const html = draft.previewHtml?.replace(`<p>${old}</p>`, `<p>${line}</p>`);
	return { ...draft, preview: lines.join("\n"), previewHtml: html };
}
const NOTE_DIVIDER = /^={10,}$/;
/** A line that already starts with a list marker from the rich editor ("- ", "• ", "1. "), maybe indented. */
const LIST_MARKER = /^\s*(?:[-•*]|\d+\.)\s/;
/**
 * Rewrites the NOTE block (payment point + extra points) of an already generated, maybe hand-edited preview
 * so step 3 note edits show up without regenerating the rest of the report.
 */
export function syncNotes(draft: MedicalDraft): MedicalDraft {
	const points = medicalNotePoints(draft).map((p) => `- ${p}`);
	const lines = draft.preview.split("\n");
	const start = lines.findIndex((l) => l.trim() === "NOTE");
	if (start < 0) return syncPaymentNote(draft);
	let end = lines.findIndex((l, i) => i > start && NOTE_DIVIDER.test(l.trim()));
	if (end < 0) end = lines.length;
	const preview = [...lines.slice(0, start + 1), ...points, ...lines.slice(end)].join("\n");
	let html = draft.previewHtml;
	if (html) {
		const open = html.search(/<p[^>]*>NOTE<\/p>/);
		if (open >= 0) {
			const head = html.indexOf("</p>", open) + 4;
			const rest = html.slice(head);
			const close = rest.search(/<p[^>]*>={10,}<\/p>/);
			const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
			html = html.slice(0, head) + points.map((p) => `<p>${escape(p)}</p>`).join("") + (close < 0 ? "" : rest.slice(close));
		}
	}
	return { ...draft, preview, previewHtml: html };
}
export type VitalPhase = "Before Surgery" | "After Surgery";
export const VITAL_KEYS = ["BP", "HR", "RR", "Temperature", "SpO₂", "GCS"] as const;
/** What the case text says about the patient, used to pick believable vital signs. */
export function caseProfile(draft: Pick<MedicalDraft, "title" | "caseText" | "fields" | "category">) {
	const text = [draft.title, draft.caseText, draft.fields.Anamnesis, draft.fields["Physical Examination"], draft.fields["Radiology Examination"], draft.fields["Operative Procedure"]].join(" ").toLowerCase();
	const has = (re: RegExp) => re.test(text);
	return {
		bleeding: has(/syok|shock|perdarahan|pendarahan|hemorrhag|haemorrhag|bleed|tembak|gunshot|\bgsw\b|tusuk|stab|amputa|ruptur|rupture/),
		trauma: has(/trauma|kecelakaan|accident|crash|tabrak|jatuh|fall|fraktur|fracture|patah|dislokasi|luka|wound|laserasi|laceration|tembak|gunshot|tusuk|stab/),
		head: has(/kepala|head|otak|brain|kranio|cranio|subdural|epidural|\bgcs\b|pingsan|unconscious|concussion|gegar/),
		infection: has(/infeksi|infection|demam|fever|febris|sepsis|abses|abscess|apendi|appendi|peritonit|kolesist|cholecyst|selulitis|cellulitis/),
		breathing: has(/sesak|dyspn|pneumotoraks|pneumothorax|hemotoraks|hemothorax|thorax|toraks|dada|chest|paru|lung|respirat/),
		burn: has(/luka bakar|burn|combustio/),
		major: draft.category === "major",
	};
}
/**
 * Random but case-aware vital signs. Before surgery they reflect the case (bleeding: low BP and fast pulse,
 * head injury: lower GCS, infection: fever, chest: fast breathing and low SpO₂); after surgery they settle
 * towards normal, keeping a trace of the case.
 */
export function randomVitals(phase: VitalPhase, draft: Pick<MedicalDraft, "title" | "caseText" | "fields" | "category">, random: () => number = Math.random): Record<string, string> {
	const c = caseProfile(draft);
	const int = (min: number, max: number) => Math.round(min + random() * (max - min));
	const dec = (min: number, max: number) => (min + random() * (max - min)).toFixed(1);
	const before = phase === "Before Surgery";
	let sys: number, dia: number, hr: number, rr: number, temp: string, spo2: number, gcs: number;
	if (before) {
		const shock = c.bleeding || (c.trauma && c.major);
		sys = shock ? int(82, 102) : c.trauma ? int(105, 128) : int(112, 138);
		dia = shock ? int(48, 64) : int(68, 88);
		hr = shock ? int(108, 132) : c.trauma || c.burn || c.infection ? int(96, 116) : int(76, 98);
		rr = c.breathing ? int(24, 32) : shock || c.burn ? int(22, 28) : int(16, 22);
		temp = c.infection ? dec(37.9, 39.3) : c.burn ? dec(37.4, 38.4) : shock ? dec(35.8, 36.5) : dec(36.4, 37.3);
		spo2 = c.breathing ? int(86, 93) : shock ? int(92, 96) : int(96, 99);
		gcs = c.head ? int(8, 13) : shock ? int(13, 15) : 15;
	} else {
		sys = int(110, 128);
		dia = int(70, 84);
		hr = c.bleeding || c.infection || c.burn ? int(84, 98) : int(72, 92);
		rr = c.breathing ? int(18, 22) : int(14, 20);
		temp = c.infection ? dec(37.0, 37.6) : dec(36.5, 37.2);
		spo2 = c.breathing ? int(95, 98) : int(97, 99);
		gcs = c.head ? int(13, 15) : 15;
	}
	const unstable = before && (sys < 90 || hr > 120 || spo2 < 90 || gcs < 9);
	return {
		[`${phase} — BP`]: `${sys}/${dia}`,
		[`${phase} — HR`]: String(hr),
		[`${phase} — RR`]: String(rr),
		[`${phase} — Temperature`]: temp,
		[`${phase} — SpO₂`]: String(spo2),
		[`${phase} — GCS`]: String(gcs),
		[before ? "Preoperative Status" : "Postoperative Status"]: before ? (unstable ? "Unstable — resuscitation before surgery" : c.bleeding || c.head || c.breathing ? "Guarded, monitored closely" : "Stable") : c.head ? "Stable, neurological observation" : "Stable",
	};
}
/** Age in whole years from a DD/MM/YYYY date of birth, or "" when the date is not valid. */
export function ageFromDob(dob: string, today = new Date()) {
	const m = dob.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
	if (!m) return "";
	const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
	let age = today.getFullYear() - year;
	if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age--;
	return age >= 0 && age < 150 ? String(age) : "";
}
/** Patient fields of a Surgery report taken from a saved patient consent. */
export function consentPatientFields(consent: { patientName: string; dob: string; gender: string; contact: string }) {
	const fields: Record<string, string> = { "Patient Name": consent.patientName.trim(), Gender: consent.gender || "Men" };
	if (consent.dob) {
		fields["Date of Birth"] = consent.dob;
		const age = ageFromDob(consent.dob);
		if (age) fields.Age = age;
	}
	if (consent.contact.trim()) fields["Contact Person"] = consent.contact.trim();
	return fields;
}
export function timestamp() {
	return (
		new Date()
			.toLocaleString("en-GB", { timeZone: "Asia/Jakarta", hour12: false })
			.replace(",", "") + " GMT+7"
	);
}
export function reportText(draft: MedicalDraft, author: string) {
	if (draft.template)
		return renderReportTemplate(draft.template, {
			...draft.fields,
			Title: draft.title || "",
			Doctor: draft.fields["Head Operation (Surgeon)"] || "",
			Note: medicalNotePoints(draft).join("\n"),
		});
	const divider = "=".repeat(90);
	const get = (key: string) => draft.fields[key] || "";
	const lines = [
		`Report Created by : ${author}`,
		divider,
		...patientFields.map((f) => `${f} : ${get(f)}`),
		divider,
		"Medical Teams & Operation :",
		`Head Operation (Surgeon) : ${get("Head Operation (Surgeon)")}`,
		"Assistant Operation",
		...get("Assistant Operation")
			.split("\n")
			.filter(Boolean)
			.map((v) => `- ${v}`),
		divider,
	];
	const vitalLabels = [
		["BP", "Blood Pressure (BP)", "mmHg"],
		["HR", "Heart Rate (HR)", "x/menit"],
		["RR", "Respiratory Rate (RR)", "x/menit"],
		["Temperature", "Temperature", "°C"],
		["SpO₂", "SpO₂", "%"],
		["GCS", "Glasgow Coma Scale (GCS)", ""],
	];
	for (const section of sections) {
		lines.push(section.title, draft.times[section.title] || "", "");
		if (section.title === "MONITORING") {
			for (const phase of ["Before Surgery", "After Surgery"]) {
				lines.push(phase);
				for (const [key, label, unit] of vitalLabels)
					lines.push(
						`${label} : ${get(`${phase} — ${key}`)}${unit ? " " + unit : ""}`,
					);
				lines.push(
					"",
					`${phase === "Before Surgery" ? "Preoperative" : "Postoperative"} Status: ${get(phase === "Before Surgery" ? "Preoperative Status" : "Postoperative Status")}`,
					"",
				);
			}
		} else
			for (const field of section.fields) {
				if (field === "Supportive Medications" && !get(field)) continue;
				const label =
					section.title === "DEBRIEF" ? `DEBRIEF — ${field}` : field;
				lines.push(`${label} :`);
				if (field.includes("Medications"))
					lines.push(
						...get(field)
							.split("\n")
							.filter((v) => v.trim())
							.map((v) => (LIST_MARKER.test(v) ? v : `- ${v}`)),
					);
				else lines.push(get(field));
				lines.push("");
			}
		lines.push(divider);
	}
	lines.push("NOTE", ...medicalNotePoints(draft).map((point) => `- ${point}`), divider);
	if (draft.consentLinks?.length) {
		lines.push(
			"PATIENT CONSENT",
			...draft.consentLinks.map((c) => `${c.name} : /share/consent/${c.token}`),
			divider,
		);
	}
	return lines.join("\n");
}
/** Offline radiology image prompt (used in demo and when Gemini is not configured). */
export function radiologyPrompt(draft: Pick<MedicalDraft, "title" | "caseText" | "fields" | "category">) {
	const text = [draft.title, draft.fields.Anamnesis, draft.fields["Physical Examination"], draft.fields["Radiology Examination"], draft.fields["Operative Procedure"]].join(" ").toLowerCase();
	const c = caseProfile(draft);
	const region = c.head ? "head" : c.breathing ? "chest" : /abdom|perut|apendi|appendi|usus|bowel|hati|liver|limpa|spleen|kolesist|cholecyst/.test(text) ? "abdomen" : /femur|paha|thigh|tibia|fibula|kaki|leg|lutut|knee|ankle/.test(text) ? "lower limb" : /humer|radius|ulna|lengan|arm|tangan|hand|wrist|bahu|shoulder|clavic/.test(text) ? "upper limb" : /pelvis|panggul|hip/.test(text) ? "pelvis" : "chest";
	const modality = c.head ? "CT scan" : region === "abdomen" ? (c.bleeding || c.trauma ? "CT scan with contrast" : "Ultrasound") : "X-ray";
	const finding = (draft.fields["Radiology Examination"] || draft.fields["Physical Examination"] || draft.fields.Anamnesis || draft.title || "").replace(/\s+/g, " ").trim().slice(0, 220);
	const prompt = `Realistic ${modality} image of the ${region} of an adult patient, clinical radiology style, grayscale, proper anatomical orientation and patient-side markers, high detail. Case: ${draft.title?.trim() || "surgical case"}. Show findings consistent with: ${finding || "the described injury"}. No text overlays, no watermark, no patient identifiers.`;
	return { modality, region, prompt };
}
export function radiologySvg(modality: string, caseText: string) {
	const safe = caseText.replace(/[<>&"']/g, "").slice(0, 80);
	return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="680" viewBox="0 0 900 680"><rect width="900" height="680" fill="#101923"/><text x="36" y="50" fill="#fff" font-family="Arial" font-size="24">SAHD · ${modality} · ROLEPLAY ILLUSTRATION</text><ellipse cx="450" cy="320" rx="210" ry="220" fill="#374553" stroke="#a6b4bf" stroke-width="4"/><ellipse cx="365" cy="320" rx="65" ry="135" fill="#17232d"/><ellipse cx="535" cy="320" rx="65" ry="135" fill="#17232d"/><path d="M450 130V510M420 175H480M420 225H480M420 275H480M420 325H480M420 375H480M420 425H480" stroke="#cbd5df" stroke-width="14"/><text x="36" y="590" fill="#b6c5d2" font-family="Arial" font-size="17">Case: ${safe}</text><text x="36" y="628" fill="#f5c77b" font-family="Arial" font-size="16">Generic torso schematic · Not a scan or case-specific finding</text></svg>`;
}

/** Import a plain-text layout without executing markup or replacing unknown tokens. */
export function fillReportTemplate(template: string, draft: MedicalDraft) {
	const values = {
		...draft.fields,
		Title: draft.title || "",
		Doctor: draft.fields["Head Operation (Surgeon)"] || "",
	};
	const output = renderReportTemplate(template, values);
	if (!output.trim() || output.length > 100000)
		throw new Error("Template kosong atau hasilnya terlalu panjang.");
	return output;
}

export function validReportTemplate(template: unknown) {
	return (
		template === undefined ||
		(typeof template === "string" &&
			template.length <= 64000 &&
			!!template.trim() &&
			!template.includes("\0"))
	);
}
export function renderReportTemplate(
	template: string,
	values: Record<string, unknown>,
) {
	const pieces: string[] = [];
	let end = 0,
		size = 0;
	for (const match of Array.from(template.matchAll(/\{\{([^{}]+)\}\}/g))) {
		const key = match[1].trim(),
			value = Object.hasOwn(values, key) ? values[key] : undefined;
		const replacement =
			typeof value === "string" || typeof value === "number"
				? String(value)
				: match[0];
		const literal = template.slice(end, match.index);
		size += literal.length + replacement.length;
		if (size > 100000) return " ".repeat(100001);
		pieces.push(literal, replacement);
		end = match.index + match[0].length;
	}
	const rest = template.slice(end);
	return size + rest.length > 100000
		? " ".repeat(100001)
		: pieces.join("") + rest;
}
