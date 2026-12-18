// Demo preview only: answers the consultation endpoints from localStorage, so the inbox,
// chat and "complete consultation" flow work without a session or database.
import { civilianConsultationStatus, specialtyLabel } from './civilian-consultation';
import { demoConsultations, demoMessages, type DemoConsultation, type DemoMessage } from './demo-seed';

const ROOMS = 'sahd-demo-consultations';
const chatKey = (id: string) => `sahd-demo-chat:${id}`;
const replies = [
	'Baik dok, terima kasih atas penjelasannya.',
	'Siap dok, akan saya ikuti anjurannya.',
	'Apakah saya perlu datang lebih awal saat kontrol?',
	'Terima kasih dok, nyerinya sudah mulai berkurang.',
];

function read<T>(key: string, fallback: () => T): T {
	try {
		const raw = localStorage.getItem(key);
		if (raw) return JSON.parse(raw) as T;
	} catch {}
	const value = fallback();
	localStorage.setItem(key, JSON.stringify(value));
	return value;
}
const rooms = () => read<DemoConsultation[]>(ROOMS, demoConsultations);
const messages = (room: DemoConsultation, doctor: string) => read<DemoMessage[]>(chatKey(room.id), () => demoMessages(room.id, room.name, doctor));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let installed = false;
export function installDemoApi(doctorName: string) {
	if (installed || typeof window === 'undefined') return;
	installed = true;
	const original = window.fetch.bind(window);
	window.fetch = async (input, init) => {
		const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.origin);
		if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/consultations')) return original(input, init);
		const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
		const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
		if (url.pathname === '/api/consultations' && method === 'GET') return json({ consultations: rooms() });
		if (url.pathname !== '/api/consultations/chat') return json({ error: 'Tidak tersedia di demo.' }, 404);
		const list = rooms();
		const room = list.find(r => r.id === (url.searchParams.get('id') || body.id));
		if (!room) return json({ error: 'Consultation tidak ditemukan.' }, 404);
		if (method === 'GET') {
			return json({ status: room.completed_at ? 'completed' : 'open', completedAt: room.completed_at, historyDeleteAt: room.history_delete_at, historyPurged: false, messages: messages(room, doctorName) });
		}
		if (method === 'PATCH' && body.action === 'complete') {
			const completedAt = new Date().toISOString();
			const historyDeleteAt = new Date(Date.now() + 72 * 3600000).toISOString();
			localStorage.setItem(ROOMS, JSON.stringify(list.map(r => (r.id === room.id ? { ...r, completed_at: completedAt, history_delete_at: historyDeleteAt } : r))));
			window.dispatchEvent(new Event('sahd-consultations-changed'));
			return json({ completedAt, historyDeleteAt });
		}
		if (method === 'POST' && typeof body.body === 'string') {
			if (room.completed_at) return json({ error: 'Consultation sudah selesai.' }, 409);
			const current = messages(room, doctorName);
			const sent: DemoMessage = { id: `${room.id}-${Date.now()}`, body: body.body.trim().slice(0, 2000), sender: 'doctor', senderName: doctorName, createdAt: new Date().toISOString() };
			localStorage.setItem(chatKey(room.id), JSON.stringify([...current, sent]));
			// A short, canned reply from the fictional patient makes the conversation feel live.
			setTimeout(() => {
				const latest = messages(room, doctorName);
				const reply: DemoMessage = { id: `${room.id}-${Date.now()}-r`, body: replies[latest.length % replies.length], sender: 'civilian', senderName: room.name, createdAt: new Date().toISOString() };
				localStorage.setItem(chatKey(room.id), JSON.stringify([...latest, reply]));
				document.dispatchEvent(new Event('visibilitychange'));
			}, 2500);
			return json({ ok: true });
		}
		return json({ ok: true });
	};
}

/** The demo consultations as dashboard appointments, with the same status rules as live data. */
export function demoAppointments(): { id: string; name: string; complaint: string; doctor: string; date: string; createdAt: string; status: string }[] {
	return rooms().map(r => ({ id: r.id, name: r.name, complaint: r.complaint, doctor: specialtyLabel(r.specialty), date: r.appointment_date, createdAt: r.created_at, status: civilianConsultationStatus(r) }));
}
