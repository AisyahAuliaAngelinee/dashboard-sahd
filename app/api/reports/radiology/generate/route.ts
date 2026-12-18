import {permissions} from '@/lib/access-policy';
import type {Profile} from '@/lib/portal-data';
import {geminiGenerate} from '@/lib/gemini';
import {serverClient, validOrigin, missingClientResponse} from '@/lib/supabase/server';

export const maxDuration = 30;

/**
 * Suggests a radiology image prompt for a Surgery report: the installed Gemini text model turns the case
 * into one prompt (study, region and expected findings). The user generates the image elsewhere and
 * attaches it manually; nothing is stored here.
 */
export async function POST(request: Request) {
	if (!validOrigin(request)) return Response.json({error: 'Origin tidak valid.'}, {status: 403});
	const client = await serverClient();
	if (!client) return missingClientResponse();
	const {
		data: {user},
	} = await client.auth.getUser();
	if (!user) return Response.json({error: 'Login diperlukan.'}, {status: 401});
	const {data: profile} = await client.from('profiles').select('division,role,job_title,access_role').eq('id', user.id).single();
	if (!profile || !permissions({id: user.id, name: '', division: profile.division || '', role: profile.role, position: profile.job_title, accessRole: profile.access_role, teams: [], providers: [], avatar: '', notifications: true} as Profile).medicalWrite)
		return Response.json({error: 'Akses anggota aktif diperlukan.'}, {status: 403});
	if (!process.env.GEMINI_API_KEY) return Response.json({error: 'Admin perlu mengisi GEMINI_API_KEY di server.'}, {status: 503});

	const body = await request.json().catch(() => null);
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
	if (!caseText) return Response.json({error: 'Isi judul atau anamnesis terlebih dahulu.'}, {status: 400});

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
		return Response.json({modality, region, prompt});
	} catch (e) {
		return Response.json({error: e instanceof Error ? e.message : 'Saran prompt radiologi gagal dibuat.'}, {status: 502});
	}
}
