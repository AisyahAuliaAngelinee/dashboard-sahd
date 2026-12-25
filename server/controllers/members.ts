import { memberEditError, normalizeMemberEdit } from "@/lib/member-edit";
import { validAssignment } from "@/lib/member-options";
import { invalidate } from "../cache/shared";
import { ensure, explain } from "../http/errors";
import { memberRoute } from "../http/route";
import { isUuid, readJson } from "../http/validate";
import type { Member } from "../auth/member";
import { assignMember, findProfile, manageMember, type ProfileRow } from "../models/members";

const requireManager = ({ row }: Member) =>
	ensure(["Admin", "Superadmin"].includes(row.access_role), 403, "Akses ditolak.");
const isNullableText = (value: unknown) => value === null || typeof value === "string";

export const assign = memberRoute(
	{ failure: "Penugasan gagal disimpan." },
	async ({ request, member }) => {
		requireManager(member);
		const body = await readJson(request);
		ensure(
			isUuid(body?.id) && typeof body.role === "string" && isNullableText(body.division),
			400,
			"Input tidak valid.",
		);
		ensure(
			isNullableText(body.position) &&
				Array.isArray(body.teams) &&
				body.teams.every((team: unknown) => typeof team === "string") &&
				validAssignment(body.role, body.division, body.position, body.teams),
			400,
			"Role, divisi, jabatan, atau team tidak valid.",
		);
		await explain(
			member.db((tx) => assignMember(tx, body)),
			{
				"Self management disabled": [
					400,
					"Admin tidak dapat mengubah penugasan akun sendiri. Hubungi Superadmin.",
				],
				"Superadmin cannot be changed here": [
					400,
					"Hanya Superadmin yang dapat mengubah penugasan akun Superadmin.",
				],
				Forbidden: [403, "Anda tidak memiliki izin untuk mengubah penugasan anggota ini."],
				"Invalid assignment": [400, "Jabatan harus sesuai dengan divisi yang dipilih."],
				"Member not found": [400, "Anggota tidak ditemukan atau sudah tidak aktif."],
			},
			[400, "Penugasan gagal disimpan. Coba kembali atau hubungi administrator."],
		);
		invalidate("members");
		return { ok: true };
	},
);

type Edit = { name: string; role: string; division: string | null; position: string | null; teams: string[]; access: string };
type EditMode = "remove" | "nameOnly" | "identityOnly" | "accessOnly" | "full";
type EditBody = Record<string, unknown>;

const editMode = (body: EditBody): EditMode => {
	if (body.remove) return "remove";
	const modes: EditMode[] = ["nameOnly", "identityOnly", "accessOnly"];
	return modes.find((mode) => body[mode] === true) ?? "full";
};
const validName = (body: EditBody) => {
	const name = typeof body.name === "string" ? body.name.trim() : "";
	ensure(name && name.length <= 100, 400, "Nama member wajib diisi, maksimal 100 karakter.");
	return name;
};

/** Each mode changes only its own fields; everything else keeps the values saved in the database. */
const edits: Record<EditMode, (body: EditBody, saved: Edit) => Edit> = {
	remove: (_, saved) => saved,
	nameOnly: (body, saved) => ({ ...saved, name: validName(body) }),
	identityOnly: (body, saved) => {
		ensure(
			["Member", "Admin"].includes(body.access as string) && saved.access !== "Superadmin",
			400,
			"Pilihan akses akun tidak valid.",
		);
		return { ...saved, name: validName(body), access: body.access as string };
	},
	accessOnly: (body, saved) => ({ ...saved, access: body.access as string }),
	full: (body) => normalizeMemberEdit(body) as Edit,
};
const savedValues = (target: ProfileRow): Edit => ({
	name: target.display_name,
	role: target.role,
	division: target.division,
	position: target.job_title,
	teams: target.teams,
	access: target.access_role,
});

export const manage = memberRoute(
	{ failure: "Perubahan gagal disimpan." },
	async ({ request, member }) => {
		requireManager(member);
		const body = await readJson(request);
		ensure(isUuid(body?.id) && typeof body.remove === "boolean", 400, "Input tidak valid.");
		const target = await member.db((tx) => findProfile(tx, body.id));
		ensure(target, 404, "Member tidak ditemukan.");
		const superadmin = member.row.access_role === "Superadmin";
		const isProtected = target.access_role === "Superadmin" || target.id === member.id;
		ensure(superadmin || !isProtected, 403, "Superadmin tidak dapat diubah di sini.");

		const mode = editMode(body);
		const data = edits[mode](body, savedValues(target));
		const invalid =
			["accessOnly", "full"].includes(mode) &&
			memberEditError(data, superadmin && target.access_role === "Superadmin");
		ensure(!invalid, 400, invalid || "");
		await explain(
			member.db((tx) => manageMember(tx, { ...data, id: target.id, remove: body.remove })),
			{
				"Last Superadmin protected": [
					400,
					"Superadmin terakhir tidak dapat dihapus atau diturunkan aksesnya.",
				],
				Forbidden: [400, "Anda tidak memiliki izin untuk mengubah anggota ini."],
				"Self management disabled": [400, "Hanya Superadmin yang dapat mengubah akun sendiri."],
				"Superadmin cannot be changed here": [
					400,
					"Hanya Superadmin yang dapat mengubah akun Superadmin.",
				],
				"Invalid assignment": [400, "Periksa jabatan dan divisi yang dipilih."],
				"Member not found": [400, "Anggota tidak ditemukan."],
			},
			[400, "Perubahan gagal disimpan. Silakan coba kembali."],
		);
		invalidate("members");
		return { ok: true };
	},
);
