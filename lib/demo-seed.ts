// Fictional records for the demo preview. Every name, case and conversation here is invented.
// They are written to the browser's localStorage once, so each demo module shows realistic data
// and every action (edit, delete, restore, chat) can be tried without a database.
import { reportText, sections, type MedicalDraft } from './medical-report';
import { fireReportText, fireTitle, type FireDraft, type FireReport } from './fire-report';
import { plasticText, randomPlasticVitals, type PlasticDraft } from './plastic-report';
import { documentText, type AnnouncementRow, type RichNode } from './announcement';
import type { SavedReport } from './report-list';
import type { ConsentRow } from './consent-list';
import type { Profile } from './portal-data';

export const DEMO_SEED_VERSION = 'sahd-demo-seed-v4';
/** Today in WIB. Demo records are dated relative to the day they are first seeded. */
export const demoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export type DemoConsultation = {
	id: string; name: string; specialty: string; appointment_date: string; appointment_time: string;
	discord_id: string; discord_username: string | null; complaint: string; created_at: string;
	completed_at: string | null; history_delete_at: string | null; history_deleted_at: string | null;
};
export type DemoMessage = { id: string; body: string; sender: string; senderName?: string; createdAt: string };

const patients = [
	['Ryu Ji Kenedy', 'Fraktur tibia kiri akibat kecelakaan motor'],
	['Liam Anderson', 'Luka robek dalam pada lengan kanan'],
	['Sophia Reed', 'Apendisitis akut'],
	['Noah Bennett', 'Dislokasi bahu kiri'],
	['Emily Stone', 'Luka tembak pada paha'],
	['Oliver Hayes', 'Perdarahan limpa pasca trauma tumpul'],
	['Mia Carter', 'Fraktur radius distal'],
	['Lucas Moreno', 'Luka bakar derajat dua pada punggung'],
	['Ava Thompson', 'Hernia inguinalis'],
	['Ethan Brooks', 'Cedera kepala ringan dengan laserasi'],
	['Isabella Cruz', 'Kolesistitis akut'],
	['Mason Reyes', 'Fraktur klavikula'],
];
const places = ['Grove Street', 'Vinewood Hills', 'Sandy Shores Airfield', 'Paleto Bay Sawmill', 'Mirror Park', 'La Mesa Warehouse', 'Del Perro Pier', 'Harmony Motel'];
const causes = ['Korsleting listrik', 'Kebocoran tabung gas', 'Puntung rokok', 'Kendaraan terbakar', 'Kelalaian saat memasak'];

/** Deterministic pseudo-random numbers so every demo browser sees the same data. */
function random(seed: number) {
	let value = seed;
	return () => {
		value = (value * 1664525 + 1013904223) % 4294967296;
		return value / 4294967296;
	};
}
const pad = (n: number) => String(n).padStart(2, '0');
/** `count` spread-out days between `from` and `to` days ago, so every chart period has data. */
function spread(seed: number, count: number, from: number, to: number) {
	const next = random(seed);
	return Array.from({ length: count }, (_, i) => Math.round(from + ((i + next()) / count) * (to - from)));
}
/** ISO time `daysAgo` days before the demo day, at `hour` WIB. */
function at(daysAgo: number, hour: number, minute = 0) {
	const date = new Date(`${demoToday()}T00:00:00+07:00`);
	date.setUTCDate(date.getUTCDate() - daysAgo);
	date.setUTCHours(date.getUTCHours() + hour, minute);
	return date.toISOString();
}
const wibDay = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));
const wibStamp = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Jakarta', hour12: false }).replace(',', '') + ' GMT+7';
const doc = (...paragraphs: string[]): RichNode => ({ type: 'doc', content: paragraphs.map(text => ({ type: 'paragraph', content: [{ type: 'text', text }] })) });

function medicalReports(profile: Profile, members: Profile[]): SavedReport[] {
	const next = random(7);
	const doctors = members.filter(m => m.division !== 'Fire Department' && m.division);
	// Busier in the latest weeks so the dashboard chart has shape in every period.
	const days = [0, 0, 1, 1, 1, 2, 2, 3, 3, 3, 4, 5, 5, 6, 8, 9, 10, 12, 13, 15, 17, 19, 22, 24, 27, 31, 36, 41, 45, 52, 60, 71, ...spread(11, 64, 74, 365), ...spread(13, 54, 370, 1400)];
	return days.map((daysAgo, i) => {
		const [name, condition] = patients[i % patients.length];
		const doctor = doctors[i % doctors.length] || profile;
		const assistant = doctors[(i + 1) % doctors.length];
		const category: 'minor' | 'major' = i % 3 === 0 ? 'major' : 'minor';
		const created = at(daysAgo, 9 + Math.floor(next() * 11), Math.floor(next() * 60));
		const stamp = wibStamp(created);
		const fields: Record<string, string> = {
			'Patient Name': name,
			'Date of Birth': `${pad(1 + (i * 7) % 28)}/${pad(1 + i % 12)}/${1975 + (i * 3) % 30}`,
			'Contact Person': `555-${String(1000 + i * 137).slice(0, 4)}`,
			Age: String(19 + (i * 5) % 40),
			Gender: i % 2 ? 'Women' : 'Men',
			'Blood Type': ['A+', 'B+', 'O+', 'AB+', 'O-'][i % 5],
			Weight: `${55 + (i * 3) % 35} kg`,
			'Job / Occupation': ['Mekanik', 'Pengemudi taksi', 'Pegawai bank', 'Petani', 'Pelajar'][i % 5],
			Anamnesis: `Pasien datang dengan keluhan ${condition.toLowerCase()}. Keluhan dirasakan sejak ${1 + i % 6} jam sebelum masuk rumah sakit.`,
			'Physical Examination': 'Kesadaran compos mentis, nyeri tekan pada area cedera, tidak ada tanda syok.',
			'Radiology Examination': category === 'major' ? 'CT scan menunjukkan cedera yang memerlukan tindakan operatif.' : 'Rontgen dalam batas yang dapat ditangani dengan tindakan minor.',
			'Type of Anesthesia': category === 'major' ? 'General anesthesia' : 'Local anesthesia',
			'Anesthetic Medications': category === 'major' ? 'Propofol 2 mg/kgBB, Fentanyl 1 mcg/kgBB' : 'Lidocaine 2%',
			'Supportive Medications': 'Ceftriaxone 1 g IV, Ketorolac 30 mg IV',
			Anesthesia: 'Berjalan lancar tanpa komplikasi.',
			'Preoperative Preparation': 'Puasa 6 jam, informed consent, pemasangan IV line.',
			'Operative Procedure': category === 'major' ? 'Open reduction internal fixation dan kontrol perdarahan.' : 'Debridement dan penjahitan luka.',
			'Postoperative Management': 'Observasi tanda vital, analgesik, dan perawatan luka.',
			'Before Surgery — BP': '120/80', 'Before Surgery — HR': '92', 'Before Surgery — RR': '20', 'Before Surgery — Temperature': '36.8', 'Before Surgery — SpO₂': '97', 'Before Surgery — GCS': '15',
			'Preoperative Status': 'Stabil',
			'After Surgery — BP': '118/78', 'After Surgery — HR': '84', 'After Surgery — RR': '18', 'After Surgery — Temperature': '36.6', 'After Surgery — SpO₂': '98', 'After Surgery — GCS': '15',
			'Postoperative Status': 'Stabil',
			'Follow Up Care': 'Kontrol ke poliklinik 7 hari lagi.',
			Status: 'Selesai',
			'Head Operation (Surgeon)': doctor.name,
			'Assistant Operation': assistant?.name || '',
		};
		const draft: MedicalDraft = {
			caseText: `${name} — ${condition}`,
			title: `${condition}`,
			paymentStatus: i % 4 === 0 ? 'unpaid' : 'paid',
			category,
			doctorId: doctor.id,
			assistantIds: assistant && assistant.id !== doctor.id ? [assistant.id] : [],
			fields,
			times: Object.fromEntries(sections.map(s => [s.title, stamp])),
			preview: '',
		};
		const deleted = i === 30;
		return {
			id: `demo-med-${i + 1}`,
			created_by: i % 2 ? doctor.id : profile.id,
			created_by_name: i % 2 ? doctor.name : profile.name,
			title: draft.title,
			payment_status: draft.paymentStatus,
			case_title: draft.caseText,
			category,
			draft,
			report_text: reportText(draft, doctor.name),
			created_at: created,
			...(deleted ? { deleted_at: at(1, 10) } : {}),
		};
	});
}

function fireReports(profile: Profile, members: Profile[]): (FireReport & { purge_after?: string })[] {
	const firefighters = members.filter(m => m.division === 'Fire Department');
	const commander = firefighters[0] || profile;
	const days = [0, 1, 2, 4, 6, 9, 13, 18, 25, 33, 47, 63, ...spread(23, 30, 66, 365), ...spread(29, 24, 370, 1400)];
	return days.map((daysAgo, i) => {
		const created = at(daysAgo, 13 + (i % 8), (i * 13) % 60);
		const resolved = i !== 0 && i !== 3;
		const draft: FireDraft = {
			location: places[i % places.length],
			incidentAt: `${wibDay(created)} ${pad(12 + (i % 8))}:${pad((i * 7) % 60)}:00 GMT+7`,
			reportDate: wibDay(created),
			status: resolved ? 'resolved' : 'pending',
			chronology: `Laporan kebakaran diterima dari warga sekitar ${places[i % places.length]}. Tim tiba di lokasi dalam ${6 + i % 5} menit.`,
			actions: 'Pemadaman dengan dua unit pemadam, evakuasi warga, dan pendinginan area.',
			damage: i % 3 ? 'Kerusakan sedang pada bangunan utama.' : 'Kerusakan ringan pada area dapur.',
			civilians: i % 4,
			locals: (i * 2) % 5,
			cause: causes[i % causes.length],
			closing: 'Area dinyatakan aman dan diserahkan kepada pemilik.',
			commanderId: commander.id,
			commanderName: commander.name,
			commanderBadge: `FD-${210 + i}`,
			commanderPosition: commander.position || 'Firefighter',
			// The demo user joins some incidents so the personal chart has Big Fire data.
			personnel: i % 2 ? [{ id: profile.id, name: profile.name, badge: 'MS-104' }] : [],
			rich: {},
		};
		return {
			id: `demo-fire-${i + 1}`,
			title: fireTitle(draft),
			status: draft.status,
			created_by: commander.id,
			created_by_name: commander.name,
			created_at: created,
			draft,
			report_text: fireReportText(draft),
		};
	});
}

/** Illustrative before/after images for the demo gallery (drawn SVG, not real photos). */
function demoPhotos(name: string, seed: number) {
	const photo = (label: string, hue: number) => {
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 45% 88%)"/><stop offset="1" stop-color="hsl(${hue + 30} 40% 72%)"/></linearGradient></defs><rect width="1200" height="900" fill="url(#g)"/><ellipse cx="600" cy="420" rx="210" ry="270" fill="hsl(${hue} 35% 80%)" stroke="#1c2e40" stroke-opacity=".25" stroke-width="6"/><path d="M520 380q80 -40 160 0M520 500q80 50 160 0" stroke="#1c2e40" stroke-opacity=".35" stroke-width="10" fill="none" stroke-linecap="round"/><text x="60" y="110" font-family="Arial" font-size="56" font-weight="700" fill="#1c2e40">${label}</text><text x="60" y="170" font-family="Arial" font-size="30" fill="#1c2e40" fill-opacity=".7">${name} · ilustrasi demo</text></svg>`;
		return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
	};
	return [
		{ id: `demo-photo-${seed}-before`, kind: 'image' as const, name: `Before — ${name}.png`, url: photo('BEFORE', 200 + seed * 25), size: 182000 },
		{ id: `demo-photo-${seed}-after`, kind: 'image' as const, name: `After — ${name}.png`, url: photo('AFTER', 150 + seed * 25), size: 176000 },
	];
}

function plasticReports(profile: Profile) {
	const rows = [
		['Chloe Park', 'Rhinoplasty pasca fraktur nasal', 'Tidak ada alergi obat'],
		['Daniel Wu', 'Revisi bekas luka pada wajah', 'Alergi penisilin'],
		['Grace Holloway', 'Blepharoplasty', 'Tidak ada alergi obat'],
		['Marcus Bell', 'Rekonstruksi telinga', 'Tidak ada alergi obat'],
		['Nora Vance', 'Skin graft pasca luka bakar', 'Alergi lateks'],
		['Ivy Morgan', 'Revisi jaringan parut pada lengan', 'Tidak ada alergi obat'],
		['Felix Grant', 'Rekonstruksi bibir pasca laserasi', 'Alergi aspirin'],
		['Ruby Lane', 'Skin graft pada tungkai', 'Tidak ada alergi obat'],
		['Owen Pierce', 'Otoplasty', 'Tidak ada alergi obat'],
		['Zara Collins', 'Revisi bekas luka bakar pada leher', 'Alergi lateks'],
		['Hugo Sterling', 'Rekonstruksi hidung', 'Tidak ada alergi obat'],
		['Leah Monroe', 'Blepharoplasty', 'Alergi penisilin'],
		['Caleb Frost', 'Revisi skin graft', 'Tidak ada alergi obat'],
		['Maya Lin', 'Rekonstruksi kelopak mata', 'Tidak ada alergi obat'],
		['Theo Ward', 'Revisi bekas luka pada dahi', 'Alergi penisilin'],
		['Elena Ruiz', 'Skin graft pada tangan', 'Tidak ada alergi obat'],
		['Jonah Kim', 'Rhinoplasty', 'Tidak ada alergi obat'],
		['Paige Hart', 'Revisi jaringan parut pada pipi', 'Alergi lateks'],
		['Victor Shaw', 'Rekonstruksi dagu', 'Tidak ada alergi obat'],
	];
	const days = [0, 3, 7, 16, 30, ...spread(31, 8, 40, 360), ...spread(37, 6, 380, 1300)];
	return rows.map(([name, reasons, condition], i) => {
		const created = at(days[i], 11 + (i % 8), 20);
		const draft: PlasticDraft = {
			name, dob: `${pad(1 + (i * 5) % 28)}/${pad(1 + i % 12)}/${1980 + i * 2}`, phone: `555-${2100 + i * 41}`, sex: i % 2 ? 'Male' : 'Female',
			job: ['Model', 'Chef', 'Aktris', 'Atlet', 'Guru'][i % 5],
			...randomPlasticVitals(random(101 + i)),
			condition, reasons, note: '', author: profile.name,
			paymentStatus: i % 2 ? 'unpaid' : 'paid', paymentMethod: i % 4 === 0 ? 'bank' : 'cash',
			newPlayer: i % 3 === 0, insuranceDays: String(1 + (i % 3)),
			notes: i % 4 === 1 ? ['Kontrol ulang 7 hari setelah tindakan'] : [],
			// The first reports carry before/after photos so the attachment gallery has something to open.
			attachments: i < 3 ? demoPhotos(name, i) : [],
		};
		return { id: `demo-plastic-v3-${i + 1}`, title: `Plastic Surgery — ${name}${draft.newPlayer ? ' (NEW)' : ''}`, draft, created_at: created, created_by: profile.id, created_by_name: profile.name, report_text: plasticText(draft) };
	});
}

function consents(profile: Profile): ConsentRow[] {
	const days = [0, 1, 2, 5, 9, 14, ...spread(43, 8, 20, 300)];
	return days.map((daysAgo, i) => {
		const [name] = patients[i % patients.length];
		const created = at(daysAgo, 10 + (i % 8));
		const date = wibDay(created);
		return {
			id: `demo-consent-${i + 1}`,
			created_by: profile.id,
			created_by_name: profile.name,
			created_at: created,
			share_token: `demo-share-${i + 1}`,
			...(i === 5 ? { deleted_at: at(2, 9) } : {}),
			data: {
				patientName: name, dob: `${pad(4 + i)}/${pad(1 + i % 12)}/${1980 + i}`, gender: i % 2 ? 'Women' : 'Men', contact: `555-${3300 + i * 17}`,
				emergencyName: ['Hana Kenedy', 'Mark Anderson', 'Julia Reed', 'Peter Bennett', 'Laura Stone', 'Sam Hayes'][i % 6],
				relationship: ['Istri', 'Ayah', 'Ibu', 'Saudara', 'Suami', 'Anak'][i % 6], emergencyContact: `555-${4400 + i * 23}`,
				patientSignature: name, medicSignature: profile.name, witnessSignature: 'Clara Williams', date,
				fileNo: `SAHD/${date.slice(6)}/${date.slice(3, 5)}/${String(101 + i).padStart(3, '0')}`,
			},
		};
	});
}

function announcements(profile: Profile): AnnouncementRow[] {
	const items: [string, string, string[], number, boolean][] = [
		['Briefing mingguan tim medis', 'Informasi jadwal dan koordinasi terbaru untuk seluruh anggota SAHD.', ['Briefing tim dijadwalkan pada Jumat pukul 20.00 WIB.', 'Pembahasan meliputi koordinasi pelayanan, penyusunan laporan, serta jadwal consultation.'], 0, true],
		['Pelatihan penanganan luka bakar', 'Sesi gabungan Medical Service dan Fire Department.', ['Pelatihan dilaksanakan di Fire Station 7 pada Sabtu pukul 19.00 WIB.', 'Seluruh anggota diharapkan hadir dengan seragam lengkap.'], 2, false],
		['Pembaruan format laporan operasi', 'Template baru wajib digunakan mulai minggu depan.', ['Bagian monitoring kini dipisah menjadi sebelum dan sesudah operasi.', 'Gunakan tombol Upload Template bila ingin memakai format divisi.'], 6, false],
		['Jadwal jaga akhir pekan', 'Pembagian shift Pillbox dan Sandy Shores.', ['Shift pagi 08.00–16.00 WIB, shift malam 16.00–00.00 WIB.', 'Tukar shift dikoordinasikan melalui kepala divisi.'], 12, false],
	];
	return items.map(([title, subtitle, body, daysAgo, pinned], i) => {
		const body_json = doc(...body);
		const time = at(daysAgo, 13, 30);
		return { id: i === 0 ? 'briefing' : `demo-announcement-${i + 1}`, title, subtitle, body_json, body_text: documentText(body_json), created_by: profile.id, created_by_name: profile.name, created_at: time, published_at: time, is_pinned: pinned, attachments: [] };
	});
}

export function demoConsultations(): DemoConsultation[] {
	const rows: [string, string, number, string, string, boolean][] = [
		['Ryu Ji Kenedy', 'Traumatology', 0, '19:30', 'Kontrol pascaoperasi tibia kiri', false],
		['Liam Anderson', 'General Practitioner', -1, '20:00', 'Konsultasi luka pada lengan', false],
		['Sophia Reed', 'General Practitioner', -2, '18:00', 'Evaluasi perawatan lanjutan', false],
		['Oliver Hayes', 'General Practitioner', -3, '21:00', 'Kontrol jahitan', false],
		['Mia Carter', 'Psychiatry', -4, '19:00', 'Sulit tidur setelah kecelakaan', false],
		['Noah Bennett', 'Traumatology', 2, '17:30', 'Konsultasi rutin bahu', true],
		['Ethan Brooks', 'Neurosurgery', 3, '20:30', 'Sakit kepala pasca cedera', true],
	];
	return rows.map(([name, specialty, daysAgo, time, complaint, done], i) => {
		const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(at(daysAgo, 12)));
		const created = at(Math.max(daysAgo, 0) + 1, 15, i * 7);
		const completed = done ? at(daysAgo - 1, 20) : null;
		return {
			id: `c-${101 + i}`, name, specialty, appointment_date: date, appointment_time: time,
			discord_id: `90000000000000${100 + i}`, discord_username: name.toLowerCase().replace(/\s+/g, '.'),
			complaint, created_at: created, completed_at: completed,
			history_delete_at: completed ? new Date(new Date(completed).getTime() + 72 * 3600000).toISOString() : null,
			history_deleted_at: null,
		};
	});
}

export function demoMessages(id: string, patient: string, doctor: string): DemoMessage[] {
	const lines: [string, string][] = [
		['patient', 'Selamat malam dok, saya ingin konsultasi sesuai jadwal.'],
		['doctor', `Selamat malam ${patient.split(' ')[0]}, silakan ceritakan keluhan yang dirasakan.`],
		['patient', 'Masih terasa nyeri saat digerakkan, terutama di pagi hari.'],
		['doctor', 'Baik, apakah ada demam, bengkak, atau kemerahan di area tersebut?'],
		['patient', 'Tidak ada demam dok, hanya sedikit bengkak.'],
		['doctor', 'Itu masih wajar. Kompres dingin 15 menit dan minum obat sesuai resep. Kita evaluasi lagi saat kontrol ya.'],
	];
	const start = new Date(`${demoToday()}T19:00:00+07:00`).getTime() - 86400000;
	return lines.map(([who, body], i) => ({
		id: `${id}-m${i + 1}`, body, sender: who === 'doctor' ? 'doctor' : 'civilian',
		senderName: who === 'doctor' ? doctor : patient,
		createdAt: new Date(start + i * 4 * 60000).toISOString(),
	}));
}

/** Writes the fictional records once per seed version. Rows already in storage are kept as they are
 * (the visitor may have edited them); only records whose id is missing are added. Returns true when anything was written. */
export function seedDemoData(profile: Profile, members: Profile[], store: Storage = localStorage) {
	if (store.getItem(DEMO_SEED_VERSION)) return false;
	const fill = (key: string, rows: { id: string }[], replaced?: RegExp) => {
		let current: { id?: string }[] = [];
		try {
			const parsed = JSON.parse(store.getItem(key) || '[]');
			// Rows from an older seed version are swapped for their current version.
			if (Array.isArray(parsed)) current = replaced ? parsed.filter(row => !replaced.test(String(row?.id))) : parsed;
		} catch {}
		const known = new Set(current.map(row => row?.id));
		const missing = rows.filter(row => !known.has(row.id));
		if (missing.length || replaced) store.setItem(key, JSON.stringify([...current, ...missing]));
	};
	fill('sahd-demo-reports', medicalReports(profile, members));
	fill('sahd-demo-fire-reports', fireReports(profile, members));
	fill('sahd-demo-plastic-reports', plasticReports(profile), /^demo-plastic-(v3-)?\d+$/);
	fill(`sahd-consents:${profile.id}`, consents(profile));
	fill('sahd-demo-announcements', announcements(profile));
	store.setItem(DEMO_SEED_VERSION, new Date().toISOString());
	return true;
}
