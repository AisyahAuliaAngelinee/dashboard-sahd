import test, { before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import "./helpers/typescript-hooks.mjs";
import { createPortalDb } from "./helpers/portal-db.mjs";

const { runAsMember } = await import("../server/db/member-session.ts");
const members = await import("../server/models/members.ts");
const reports = await import("../server/models/reports.ts");
const consents = await import("../server/models/consents.ts");
const announcements = await import("../server/models/announcements.ts");
const consultations = await import("../server/models/consultations.ts");
const notifications = await import("../server/models/notifications.ts");
const trash = await import("../server/models/trash.ts");
const { prepareReport } = await import("../server/services/reports.ts");
const { databaseMessage } = await import("../server/http/errors.ts");
const { sql } = await import("drizzle-orm");

let pg, db, sent;
const people = {};
const as = (name, work) => runAsMember(db, people[name], work);

async function addMember(name, { access = "Member", active = true, verified = true } = {}) {
	const sub = randomUUID();
	const session_id = randomUUID();
	await pg.query("insert into auth.users(id) values($1)", [sub]);
	await pg.query("insert into auth.sessions(id,user_id) values($1,$2)", [session_id, sub]);
	await pg.query(
		"insert into public.profiles(id,display_name,division,job_title,access_role,is_active) values($1,$2,'Medical Service','Doctor Resident',$3,$4)",
		[sub, name, access, active],
	);
	if (verified)
		await pg.query("insert into public.verified_discord_sessions(session_id,user_id) values($1,$2)", [session_id, sub]);
	people[name] = { sub, session_id };
}
const author = (name) => ({ id: people[name].sub, name });
const surgery = (extra = {}) => ({
	title: "Appendectomy",
	case_title: "Nyeri perut",
	category: "minor",
	payment_status: "unpaid",
	report_text: "Isi laporan",
	draft: { title: "Appendectomy", doctorId: people.Ayu.sub, fields: { "Patient Name": "Budi", Anamnesis: "Panjang" }, ...extra },
});

before(async () => {
	({ pg, db, sent } = await createPortalDb());
	await addMember("Ayu");
	await addMember("Bima");
	await addMember("Sari", { access: "Superadmin" });
	await addMember("Nonaktif", { active: false });
	await addMember("Belum", { verified: false });
});

test("only an active member with a verified session passes the gate", async () => {
	const find = (name) => as(name, (tx) => members.findActiveProfile(tx, people[name].sub));
	assert.equal((await find("Ayu")).display_name, "Ayu");
	assert.equal(await find("Nonaktif"), undefined);
	assert.equal(await find("Belum"), undefined);
});

test("the member role and claims never outlive their transaction", async () => {
	await as("Ayu", (tx) => members.listDirectory(tx));
	const { rows } = await pg.query("select current_user as role, current_setting('request.jwt.claims', true) as claims");
	assert.notEqual(rows[0].role, "authenticated");
	assert.ok(!rows[0].claims);
});

test("identity is set in the same message as begin, and only from strict UUIDs", async () => {
	sent.length = 0;
	await as("Ayu", (tx) => members.listDirectory(tx));
	assert.equal(sent.length, 2);
	assert.match(sent[0], /^begin; select set_config/);
	assert.equal(sent[1], "commit");
	sent.length = 0;
	const forged = { ...people.Ayu, session_id: "x', true); reset role; --" };
	await assert.rejects(runAsMember(db, forged, (tx) => members.listDirectory(tx)), /Invalid member claims/);
	assert.deepEqual(sent, []);
});

test("a failed transaction is rolled back and leaves no identity behind", async () => {
	sent.length = 0;
	await assert.rejects(as("Ayu", () => Promise.reject(new Error("stop"))), /stop/);
	assert.equal(sent.at(-1), "rollback");
	const { rows } = await pg.query("select current_user as role");
	assert.notEqual(rows[0].role, "authenticated");
});

test("privileged tables stay closed to members even though the connection is privileged", async () => {
	await assert.rejects(
		as("Ayu", (tx) => tx.execute(sql`select * from public.verified_discord_sessions`)),
		(error) => /permission denied/.test(databaseMessage(error)),
	);
	await assert.rejects(
		as("Ayu", (tx) => tx.execute(sql`update public.profiles set access_role = 'Superadmin'`)),
		(error) => /permission denied/.test(databaseMessage(error)),
	);
});

test("each report kind can be created, listed without its document, opened, edited and trashed", async () => {
	const values = {
		medical: surgery(),
		fire: { title: "Kebakaran", status: "resolved", report_text: "x", draft: { location: "Paleto", chronology: "Panjang" } },
		plastic: { title: "Plastic", report_text: "x", draft: { name: "Budi", newPlayer: true, paymentStatus: "unpaid", reasons: "Panjang" } },
	};
	const listed = {
		medical: { title: "Appendectomy", fields: { "Patient Name": "Budi", "Head Operation (Surgeon)": null } },
		fire: { location: "Paleto" },
		plastic: { newPlayer: true, paymentStatus: "unpaid" },
	};
	for (const kind of ["medical", "fire", "plastic"]) {
		const saved = await as("Ayu", (tx) => reports.saveReport(tx, kind, undefined, values[kind], author("Ayu")));
		assert.match(saved.created_at, /^\d{4}-\d\d-\d\dT.*Z$/);
		const [row] = await as("Bima", (tx) => reports.listReports(tx, kind));
		assert.deepEqual(row.draft, listed[kind]);
		assert.equal("report_text" in row, false);
		assert.deepEqual((await as("Bima", (tx) => reports.findReport(tx, kind, saved.id))).draft, values[kind].draft);
		const edited = await as("Bima", (tx) => reports.saveReport(tx, kind, saved.id, { ...values[kind], title: "Baru" }, author("Bima")));
		assert.equal(edited.title, "Baru");
		assert.equal(edited.created_by, people.Ayu.sub);
		await as("Ayu", (tx) => reports.trashReports(tx, kind, [saved.id]));
		assert.deepEqual(await as("Ayu", (tx) => reports.listReports(tx, kind)), []);
		assert.equal(await as("Ayu", (tx) => reports.findReport(tx, kind, saved.id)), undefined);
	}
	const items = await as("Ayu", trash.listTrash);
	assert.equal(items.length, 3);
	assert.match(items[0].purge_after, /Z$/);
	assert.deepEqual(await as("Bima", trash.listTrash), [], "members only see their own trash");
	await as("Ayu", (tx) => trash.manageTrash(tx, "restore", items.map(({ id, kind }) => ({ id, kind }))));
	assert.equal((await as("Ayu", (tx) => reports.summarizeFire(tx))).length, 1);
});

test("an inactive member cannot read or write reports", async () => {
	assert.deepEqual(await as("Nonaktif", (tx) => reports.listReports(tx, "medical")), []);
	await assert.rejects(as("Nonaktif", (tx) => reports.saveReport(tx, "medical", undefined, surgery(), author("Nonaktif"))));
});

test("dashboard summaries keep the team needed for performance counts", async () => {
	const [row] = await as("Bima", (tx) => reports.summarizeMedical(tx));
	assert.equal(row.doctor_id, people.Ayu.sub);
	assert.equal(row.assistant_ids, null);
	assert.equal("draft" in row, false);
});

test("a surgery report takes team names from the directory and drops temporary links", async () => {
	const body = {
		...surgery({
			assistantIds: [people.Bima.sub],
			fields: { "Head Operation (Surgeon)": "Nama palsu" },
			attachments: [
				{ name: "a.png", path: "x/y.png", url: "https://signed.example/token" },
				{ name: "link", kind: "link", url: "https://example.com" },
			],
		}),
	};
	const prepared = await as("Ayu", (tx) => prepareReport("medical", body, tx));
	assert.equal(prepared.draft.fields["Head Operation (Surgeon)"], "Ayu");
	assert.equal(prepared.draft.fields["Assistant Operation"], "Bima");
	assert.equal(prepared.draft.attachments[0].url, undefined);
	assert.equal(prepared.draft.attachments[1].url, "https://example.com");
	const rejects = (patch, message) =>
		assert.rejects(as("Ayu", (tx) => prepareReport("medical", { ...body, draft: { ...body.draft, ...patch } }, tx)), { message, status: 400 });
	await rejects({ doctorId: people.Nonaktif.sub }, "Dokter tidak ditemukan.");
	await rejects({ assistantIds: [randomUUID()] }, "Assistant Operation tidak ditemukan atau tidak aktif.");
	await rejects({ consentLinks: [{ id: randomUUID(), token: randomUUID(), name: "X" }] }, "Patient consent tidak ditemukan atau sudah dihapus.");
	await assert.rejects(as("Ayu", (tx) => prepareReport("medical", null, tx)), { status: 400 });
});

test("consents are saved, linked to a report and trashed", async () => {
	const data = { patientName: "Budi", dob: "01/01/2000", gender: "Men", contact: "", emergencyName: "Ani", relationship: "", emergencyContact: "", patientSignature: "Budi", medicSignature: "Ayu", witnessSignature: "Ani", date: "25/12/2026" };
	const saved = await as("Ayu", (tx) => consents.saveConsent(tx, undefined, data, author("Ayu")));
	const [token] = await as("Bima", (tx) => consents.findConsentTokens(tx, [saved.id]));
	assert.equal(token.share_token, saved.share_token);
	const [report] = await as("Ayu", (tx) => reports.listReports(tx, "medical"));
	const linked = await as("Ayu", (tx) => consents.createReportConsent(tx, data, report.id));
	assert.equal(linked.data.patientName, "Budi");
	assert.match(linked.created_at, /Z$/);
	const opened = await as("Ayu", (tx) => reports.findReport(tx, "medical", report.id));
	assert.equal(opened.draft.consentLinks[0].id, linked.id);
	await as("Ayu", (tx) => consents.trashConsents(tx, [saved.id]));
	assert.deepEqual((await as("Ayu", consents.listConsents)).map((c) => c.id), [linked.id]);
});

test("announcements respect column grants, pinning and voting rules", async () => {
	const poll = { id: randomUUID(), question: "Setuju?", options: ["Ya", "Tidak"], closesAt: new Date(Date.now() + 86400000).toISOString() };
	const body_json = { type: "doc", content: [{ type: "poll", attrs: poll }] };
	const values = { title: "Briefing", subtitle: "", body_json, body_text: "Isi", attachments: [] };
	const row = await as("Ayu", (tx) => announcements.createAnnouncement(tx, values, people.Ayu.sub));
	assert.equal(row.title, "Briefing");
	assert.equal(row.is_pinned, false);
	await as("Ayu", (tx) => announcements.updateAnnouncement(tx, row.id, { is_pinned: true }));
	assert.equal((await as("Bima", announcements.listAnnouncements))[0].is_pinned, true);
	await as("Ayu", (tx) => announcements.castVote(tx, row.id, poll.id, 0));
	await as("Bima", (tx) => announcements.castVote(tx, row.id, poll.id, 1));
	const votes = await as("Bima", (tx) => announcements.countVotes(tx, row.id, poll.id, people.Bima.sub));
	assert.deepEqual(votes.sort((a, b) => a.option - b.option), [{ option: 0, votes: 1, mine: false }, { option: 1, votes: 1, mine: true }]);
	await assert.rejects(
		as("Ayu", (tx) => announcements.updateAnnouncement(tx, row.id, { ...values, body_json: { type: "doc", content: [] } })),
		(error) => databaseMessage(error) === "Voting that has responses cannot be edited or removed",
	);
	const mine = await as("Bima", (tx) => notifications.listNotifications(tx, people.Bima.sub));
	assert.ok(mine.some((n) => n.target_path === `/announcements/${row.id}`));
	await as("Bima", (tx) => notifications.markNotificationsRead(tx, people.Bima.sub, { id: mine[0].id }));
	assert.ok((await as("Bima", (tx) => notifications.listNotifications(tx, people.Bima.sub))).find((n) => n.id === mine[0].id).read_at);
	await as("Ayu", (tx) => announcements.trashAnnouncements(tx, [row.id]));
	assert.deepEqual(await as("Ayu", announcements.listAnnouncements), []);
});

test("only a recipient can read, answer or complete a consultation", async () => {
	const { rows } = await pg.query(
		"insert into public.civilian_consultations(name,specialty,appointment_date,appointment_time,discord_username,complaint) values('Warga','Psychiatry','2027-01-10','10:00','warga','Cemas') returning id",
	);
	const id = rows[0].id;
	await pg.query("insert into public.civilian_consultation_recipients values($1,$2)", [id, people.Ayu.sub]);
	await as("Ayu", (tx) => consultations.sendMessage(tx, id, "Halo"));
	const chat = await as("Ayu", (tx) => consultations.findConversation(tx, id));
	assert.deepEqual(chat.messages.map((m) => [m.sender, m.body]), [["doctor", "Halo"]]);
	assert.equal((await as("Ayu", consultations.listConsultations))[0].appointment_date, "2027-01-10");
	for (const outsider of ["Bima", "Sari"]) {
		assert.deepEqual(await as(outsider, consultations.listConsultations), []);
		assert.equal(await as(outsider, (tx) => consultations.findConversation(tx, id)), undefined);
		await assert.rejects(as(outsider, (tx) => consultations.sendMessage(tx, id, "Halo")));
	}
	const result = await as("Ayu", (tx) => consultations.completeConsultation(tx, id));
	assert.ok(result.completedAt);
});

test("devices are updated in place and stay private to their owner", async () => {
	const device = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "a", auth: "b" } };
	await as("Ayu", (tx) => notifications.saveDevice(tx, people.Ayu.sub, device));
	await as("Ayu", (tx) => notifications.saveDevice(tx, people.Ayu.sub, device));
	assert.equal((await as("Ayu", (tx) => notifications.listDevices(tx, people.Ayu.sub))).length, 1);
	assert.deepEqual(await as("Bima", (tx) => notifications.listDevices(tx, people.Ayu.sub)), []);
	await as("Ayu", (tx) => notifications.removeDevice(tx, people.Ayu.sub, device.endpoint));
	assert.deepEqual(await as("Ayu", (tx) => notifications.listDevices(tx, people.Ayu.sub)), []);
});

test("member management keeps its database protections", async () => {
	const change = { id: people.Bima.sub, role: "SAHD", division: "Medical Service", position: "General Practitioner", teams: [] };
	await as("Sari", (tx) => members.assignMember(tx, change));
	assert.equal((await as("Sari", (tx) => members.findProfile(tx, people.Bima.sub))).job_title, "General Practitioner");
	const demote = { ...change, id: people.Sari.sub, name: "Sari", access: "Member", remove: false };
	await assert.rejects(as("Sari", (tx) => members.manageMember(tx, demote)), (error) => databaseMessage(error) === "Last Superadmin protected");
	await assert.rejects(as("Ayu", (tx) => members.assignMember(tx, change)), (error) => databaseMessage(error) === "Forbidden");
	await as("Ayu", (tx) => members.updateOwnProfile(tx, people.Bima.sub, { display_name: "Diretas" }));
	assert.equal((await as("Ayu", (tx) => members.findProfile(tx, people.Bima.sub))).display_name, "Bima");
});
