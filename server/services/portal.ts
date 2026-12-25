import type { User } from "@supabase/supabase-js";
import { civilianConsultationStatus } from "@/lib/civilian-consultation";
import type { Notice, Profile, Surgery } from "@/lib/portal-data";
import type { Bootstrap } from "@/lib/portal-server";
import { reportMemberIds, reportPersonnelIds } from "@/lib/report-involvement";
import { canSeeReportPerformance } from "@/lib/report-performance";
import type { Member } from "../auth/member";
import { sharedRead } from "../cache/shared";
import { databaseMessage } from "../http/errors";
import { listAnnouncements } from "../models/announcements";
import { listConsultations } from "../models/consultations";
import { listDirectory, type DirectoryRow, type ProfileRow } from "../models/members";
import { listNotifications } from "../models/notifications";
import { summarizeFire, summarizeMedical, summarizePlastic } from "../models/reports";
import { signPaths } from "./files";

type Rows<T extends (...args: never[]) => Promise<unknown[]>> = Awaited<ReturnType<T>>;

const PARTIAL_DATA =
	"Sebagian data belum dapat dimuat. Periksa koneksi dan migration database; data contoh tidak digunakan sebagai pengganti.";
const providerNames: Record<string, string> = { email: "Register", google: "Google" };

const toMember = (row: DirectoryRow, avatars: Map<string, string>): Profile => ({
	id: row.id,
	name: row.display_name || "Member",
	badgeNumber: row.badge_number || "",
	role: row.role || "SAHD",
	accessRole: (row.access_role || "Member") as Profile["accessRole"],
	division: row.division || "Belum ditetapkan",
	position: row.job_title || "",
	teams: row.teams ?? [],
	providers: row.providers ?? [],
	avatar: avatars.get(row.avatar_path || "") || row.avatar_url || "",
	tutorialCompleted: true,
	notifications: true,
});

const firstText = (values: unknown[]) =>
	values.find((value): value is string => typeof value === "string" && !!value.trim())?.trim();

/** Name and picture from the login provider. */
function accountDetails(user: User | null) {
	const metadata = user?.user_metadata ?? {};
	const discord = user?.identities?.find((identity) => identity.provider === "discord");
	const usesDiscord =
		user?.app_metadata?.provider === "discord" || (user?.identities?.length === 1 && !!discord);
	const details = { ...metadata, ...discord?.identity_data } as Record<string, unknown>;
	const picture = metadata.avatar_url || metadata.picture;
	return {
		providers: (user?.identities ?? []).map(
			(identity) => providerNames[identity.provider] ?? "Discord",
		),
		avatar: typeof picture === "string" && picture.startsWith("https://") ? picture : "",
		accountName: usesDiscord
			? firstText([
					details.global_name,
					details.full_name,
					details.name,
					details.preferred_username,
					details.user_name,
				])
			: undefined,
	};
}

function toOwnProfile(row: ProfileRow, user: User | null, avatars: Map<string, string>): Profile {
	const { providers, avatar, accountName } = accountDetails(user);
	return {
		...toMember({ ...row, avatar_url: null }, avatars),
		providers,
		avatar: avatars.get(row.avatar_path || "") || avatar,
		...(accountName && { accountName }),
		tutorialCompleted: row.tutorial_completed_at !== null,
		notifications: row.notifications_enabled,
	};
}

const completed = (row: { id: string; created_by: string; created_at: string }) => ({
	id: row.id,
	createdBy: row.created_by,
	performedAt: row.created_at,
	status: "completed" as const,
});
const toSurgery = (row: Rows<typeof summarizeMedical>[number]): Surgery => ({
	...completed(row),
	category: row.category as Surgery["category"],
	doctorId: row.doctor_id ?? undefined,
	doctorName: row.doctor_name ?? undefined,
	participantIds: reportMemberIds(row.assistant_ids),
	// Older reports list assistants by name only.
	assistantNames:
		row.assistant_ids == null ? (row.assistant_names ?? "").split("\n").filter(Boolean) : [],
	final: true,
});
const toFire = (row: Rows<typeof summarizeFire>[number]): Surgery => ({
	...completed(row),
	category: "minor",
	participantIds: [row.commander_id ?? [], reportPersonnelIds(row.personnel)].flat(),
	final: row.status === "resolved",
});
const toOther = (row: Rows<typeof summarizePlastic>[number]): Surgery => ({
	...completed(row),
	category: "minor",
	final: true,
});
const toNotice = (row: Rows<typeof listNotifications>[number]): Notice => ({
	id: row.id,
	title: row.title,
	body: row.body || "",
	type: row.is_mentioned ? "mention" : (row.type as Notice["type"]),
	href: row.target_path,
	read: !!row.read_at,
	at: new Date(row.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }),
});

/**
 * Data for the portal shell and dashboard. Personal rows share one transaction; rows that every member
 * sees identically come from the server cache, so a refresh by many members costs one query, not one each.
 */
export async function loadPortal(member: Member): Promise<Bootstrap> {
	let failed = false;
	// One failing section must not take the whole portal down: show the rest with a warning.
	const orEmpty = <T>(rows: Promise<T[]>): Promise<T[]> =>
		rows.catch((error) => {
			failed = true;
			console.error("Portal data failure:", databaseMessage(error) || error?.name);
			return [];
		});
	const leads = canSeeReportPerformance(member.row.job_title);
	const [auth, notices, appointments, directory, medical, fires, plastic, announcements] =
		await Promise.all([
			member.supabase.auth.getUser(),
			orEmpty(member.db((tx) => listNotifications(tx, member.id))),
			orEmpty(member.db(listConsultations)),
			orEmpty(sharedRead(member, "members", "directory", listDirectory)),
			orEmpty(sharedRead(member, "medical-reports", "summary", summarizeMedical)),
			orEmpty(sharedRead(member, "fire-reports", "summary", summarizeFire)),
			leads
				? orEmpty(sharedRead(member, "plastic-reports", "summary", summarizePlastic))
				: undefined,
			orEmpty(sharedRead(member, "announcements", "list", listAnnouncements)),
		]);
	const avatars = await signPaths(
		member.supabase,
		"avatars",
		[member.row, ...directory].flatMap((row) => row.avatar_path || []),
	);
	const surgeries = medical.map(toSurgery);
	const bigFire = fires.map(toFire);
	return {
		mode: "live",
		profile: toOwnProfile(member.row, auth.data.user, avatars),
		members: directory.map((row) => toMember(row, avatars)),
		notices: notices.map(toNotice),
		appointments: appointments.map((row) => ({
			id: row.id,
			name: row.name,
			complaint: row.complaint,
			doctor: row.specialty,
			date: row.appointment_date,
			createdAt: row.created_at,
			status: civilianConsultationStatus(row),
		})),
		surgeries,
		bigFires: bigFire.filter((report) => report.final),
		performance: plastic && { surgery: surgeries, bigFire, others: plastic.map(toOther) },
		// The dashboard shows newest first; pinning only affects the announcements page.
		announcements: announcements
			.toSorted((a, b) => b.created_at.localeCompare(a.created_at))
			.map((row) => ({
				id: row.id,
				title: row.title,
				subtitle: row.subtitle || "",
				body: row.body_text || "",
				publishedAt: row.published_at ?? row.created_at,
			})),
		error: failed ? PARTIAL_DATA : null,
	};
}
