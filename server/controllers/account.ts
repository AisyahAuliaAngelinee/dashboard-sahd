import { attachmentFileType } from "@/lib/fire-attachments";
import { validPushSubscription } from "@/lib/push-validation";
import type { Member } from "../auth/member";
import { invalidate } from "../cache/shared";
import { ensure, explain } from "../http/errors";
import { memberRoute } from "../http/route";
import { isUuid, readJson } from "../http/validate";
import { updateOwnProfile } from "../models/members";
import {
	listDevices,
	markNotificationsRead,
	removeDevice,
	saveDevice,
} from "../models/notifications";
import { signPaths } from "../services/files";

const AVATAR_LIMIT = 2 * 1024 * 1024;

async function completeTutorial(member: Member) {
	await member.db((tx) =>
		updateOwnProfile(tx, member.id, { tutorial_completed_at: new Date().toISOString() }),
	);
	return { ok: true };
}

export const updateProfile = memberRoute(
	{ failure: "Profil gagal disimpan." },
	async ({ request, member }) => {
		const body = await readJson(request);
		if (body?.action === "complete_tutorial") return completeTutorial(member);
		const name = typeof body?.name === "string" ? body.name.trim() : "";
		ensure(
			name && name.length <= 100 && typeof body.notifications === "boolean",
			400,
			"Profil tidak valid.",
		);
		const badge: unknown = body.badgeNumber;
		ensure(
			badge === undefined ||
				(typeof badge === "string" && /^([A-Za-z0-9-]{1,20})?$/.test(badge.trim())),
			400,
			"Badge number maksimal 20 karakter: huruf, angka, atau strip.",
		);
		await member.db((tx) =>
			updateOwnProfile(tx, member.id, {
				display_name: name,
				notifications_enabled: body.notifications,
				...(badge !== undefined && { badge_number: badge.trim() || null }),
			}),
		);
		invalidate("members");
		return { ok: true };
	},
);

export const uploadAvatar = memberRoute(
	{ failure: "Foto gagal disimpan pada profil." },
	async ({ request, member }) => {
		const file = (await request.formData().catch(() => null))?.get("avatar");
		ensure(
			file instanceof File && file.size > 0 && file.size <= AVATAR_LIMIT,
			400,
			"Foto maksimal 2 MB.",
		);
		const bytes = new Uint8Array(await file.arrayBuffer());
		const type = attachmentFileType(bytes);
		ensure(
			type?.kind === "image" && type.mime === file.type,
			400,
			"Gunakan file PNG, JPEG atau WebP yang valid.",
		);
		const path = `${member.id}/${crypto.randomUUID()}.${type.ext}`;
		const avatars = member.supabase.storage.from("avatars");
		const { error } = await avatars.upload(path, bytes, { contentType: type.mime });
		ensure(!error, 500, "Upload foto gagal.");
		try {
			await member.db((tx) => updateOwnProfile(tx, member.id, { avatar_path: path }));
		} catch (failure) {
			await avatars.remove([path]);
			throw failure;
		}
		invalidate("members");
		const avatar = (await signPaths(member.supabase, "avatars", [path])).get(path);
		ensure(avatar, 500, "Foto tersimpan; preview belum dapat dimuat.");
		return { avatar };
	},
);

const consultationPath = /^\/consultations\/[a-zA-Z0-9-]+$/;
export const markRead = memberRoute(
	{ failure: "Status notifikasi gagal disimpan." },
	async ({ request, member }) => {
		const body = await readJson(request);
		const { id, targetPath } = body ?? {};
		ensure(
			body &&
				(id === undefined || isUuid(id)) &&
				(targetPath === undefined ||
					(typeof targetPath === "string" && consultationPath.test(targetPath))),
			400,
			"Input tidak valid.",
		);
		await member.db((tx) => markNotificationsRead(tx, member.id, { id, targetPath }));
		return { ok: true };
	},
);

const pushConfigured = () =>
	!!(
		process.env.VAPID_PUBLIC_KEY &&
		process.env.VAPID_PRIVATE_KEY &&
		process.env.VAPID_SUBJECT &&
		process.env.SUPABASE_SERVICE_ROLE_KEY
	);

export const readDevices = memberRoute(
	{ failure: "Pengaturan notifikasi perangkat gagal dimuat." },
	async ({ member }) => ({
		configured: pushConfigured(),
		publicKey: process.env.VAPID_PUBLIC_KEY || null,
		subscriptions: await member.db((tx) => listDevices(tx, member.id)),
		error: null,
	}),
);

export const addDevice = memberRoute(
	{ failure: "Perangkat gagal didaftarkan." },
	async ({ request, member }) => {
		ensure(pushConfigured(), 503, "Notifikasi perangkat belum dikonfigurasi oleh admin.");
		const body = await readJson(request);
		ensure(validPushSubscription(body), 400, "Subscription perangkat tidak valid.");
		await explain(
			member.db((tx) => saveDevice(tx, member.id, body)),
			{},
			[
				400,
				"Perangkat gagal didaftarkan. Jika memakai akun lain di browser ini, matikan notifikasi pada akun sebelumnya terlebih dahulu.",
			],
		);
		return { ok: true };
	},
);

export const deleteDevice = memberRoute(
	{ failure: "Gagal mematikan notifikasi perangkat." },
	async ({ request, member }) => {
		const endpoint: unknown = (await readJson(request))?.endpoint;
		ensure(typeof endpoint === "string", 400, "Perangkat tidak valid.");
		await member.db((tx) => removeDevice(tx, member.id, endpoint));
		return { ok: true };
	},
);
