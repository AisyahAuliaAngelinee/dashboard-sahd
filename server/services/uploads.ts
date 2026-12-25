import { ATTACHMENT_ERROR, attachmentLimit, uploadFileType } from "@/lib/fire-attachments";
import type { Member } from "../auth/member";
import { ensure } from "../http/errors";
import { signPaths } from "./files";

/** Stores one attachment in the member's folder after checking its size and its actual bytes. */
export async function storeAttachment(request: Request, member: Member, bucket: string) {
	const file = (await request.formData().catch(() => null))?.get("file");
	ensure(
		file instanceof File && file.size > 0 && file.size <= attachmentLimit,
		400,
		"File maksimal 4 MB.",
	);
	const bytes = new Uint8Array(await file.arrayBuffer());
	const type = uploadFileType(bytes, file.type);
	ensure(type, 400, ATTACHMENT_ERROR);
	const path = `${member.id}/${crypto.randomUUID()}.${type.ext}`;
	const { error } = await member.supabase.storage
		.from(bucket)
		.upload(path, bytes, { contentType: type.mime });
	ensure(!error, 500, "Upload gagal. Periksa koneksi storage dan coba kembali.");
	const url = (await signPaths(member.supabase, bucket, [path])).get(path);
	return {
		id: crypto.randomUUID(),
		name: file.name.slice(0, 200),
		kind: type.kind,
		path,
		size: file.size,
		url,
	};
}
