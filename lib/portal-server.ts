import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { currentMember, type Member } from "@/server/auth/member";
import { loadPortal } from "@/server/services/portal";
import type { PerformanceReports } from "./report-performance";
import { demoAllowed } from "./supabase/server";
import {
	demoProfile,
	demoMembers,
	demoNotices,
	demoAppointments,
	type Profile,
	type Notice,
	type Appointment,
	type Surgery,
} from "./portal-data";
export type Bootstrap = {
	mode: "demo" | "live";
	profile: Profile;
	members: Profile[];
	notices: Notice[];
	appointments: Appointment[];
	surgeries: Surgery[];
	bigFires: Surgery[];
	performance?: PerformanceReports;
	announcements: {
		id: string;
		title: string;
		subtitle: string;
		body: string;
		publishedAt: string;
	}[];
	error: string | null;
};

const demoBootstrap: Bootstrap = {
	mode: "demo",
	profile: demoProfile,
	members: demoMembers,
	notices: demoNotices,
	appointments: demoAppointments,
	surgeries: [],
	bigFires: [],
	announcements: [
		{
			id: "briefing",
			title: "Briefing tim medis — Jumat, 9 Oktober",
			subtitle:
				"Informasi jadwal dan koordinasi terbaru untuk seluruh anggota SAHD.",
			body: "Briefing tim dijadwalkan pada Jumat pukul 20.00 WIB. Pembahasan meliputi koordinasi pelayanan, penyusunan laporan, serta jadwal consultation.",
			publishedAt: "2026-10-08T06:30:00Z",
		},
	],
	error: null,
};

/** The signed-in member, or null for the local demo; everyone else goes to the login page. */
async function portalMember(): Promise<Member | null> {
	const member = await currentMember();
	if (member) return member;
	const demo = demoAllowed() && (await cookies()).get("sahd-demo")?.value === "active";
	if (demo) return null;
	redirect("/login");
}

/** Auth gate for pages that load their own data; costs nothing extra when the layout already checked. */
export async function requirePortalSession() {
	await portalMember();
}
export const portalBootstrap = cache(async (): Promise<Bootstrap> => {
	const member = await portalMember();
	return member ? loadPortal(member) : demoBootstrap;
});
