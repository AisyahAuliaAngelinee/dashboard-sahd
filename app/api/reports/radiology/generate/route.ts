import {geminiGenerate} from '@/lib/gemini';
import {ensure, HttpError} from '@/server/http/errors';
import {memberRoute} from '@/server/http/route';
import {readJson} from '@/server/http/validate';

export const maxDuration = 30;

/**
 * Suggests a radiology image prompt for a Surgery report: the installed Gemini text model turns the case
 * into one prompt (study, region and expected findings). The user generates the image elsewhere and
 * attaches it manually; nothing is stored here.
 */
export const POST = memberRoute({failure: 'Saran prompt radiologi gagal dibuat.', can: 'medicalWrite'}, async ({request}) => {
	ensure(process.env.GEMINI_API_KEY, 503, 'Admin perlu mengisi GEMINI_API_KEY di server.');

	const body = await readJson(request);
	const text = (key: string, max: number) => (typeof body?.[key] === 'string' ? body[key].trim().slice(0, max) : '');
	const caseText = [
		['Judul', text('title', 300)],
		['Anamnesis', text('anamnesis', 4000)],
		['Physical Examination', text('physical', 3000)],
		['Radiology Examination', text('radiology', 3000)],
		['Operative Procedure', text('procedure', 3000)],
	]
		.filter(([, value]) => value)
		.map(([label, value]) => `${label}: ${value}`)
		.join('\n');
	ensure(caseText, 400, 'Isi judul atau anamnesis terlebih dahulu.');

	try {
		const planned = await geminiGenerate(
			process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite',
			`You write prompts for a medical image generator used in a fictional roleplay hospital report.
From the case below, choose the single most fitting radiology study (X-ray, CT, MRI or Ultrasound) and body region, and describe the expected findings.
Return JSON only: {"modality":"X-Ray|CT|MRI|Ultrasound","region":"short body region","prompt":"one detailed English prompt for a realistic grayscale radiology image showing the findings, clinical film look, no text, no labels, no watermark, no people or faces"}.

Case:
${caseText}`,
			{temperature: 0.4, responseMimeType: 'application/json'},
		);
		let plan: {modality?: string; region?: string; prompt?: string};
		try {
			plan = JSON.parse(planned.filter(p => !p.thought).map(p => p.text || '').join(''));
		} catch {
			throw new Error('Format prompt radiologi dari Gemini tidak valid.');
		}
		const modality = ['X-Ray', 'CT', 'MRI', 'Ultrasound'].includes(plan?.modality || '') ? plan.modality! : 'X-Ray';
		const region = typeof plan?.region === 'string' ? plan.region.slice(0, 60) : '';
		const prompt = typeof plan?.prompt === 'string' && plan.prompt.trim() ? plan.prompt.trim().slice(0, 2000) : '';
		if (!prompt) throw new Error('Gemini tidak mengembalikan prompt radiologi.');
		return {modality, region, prompt};
	} catch (e) {
		throw new HttpError(502, e instanceof Error ? e.message : 'Saran prompt radiologi gagal dibuat.');
	}
});
