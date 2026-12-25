import type { permissions } from "@/lib/access-policy";
import { memberRoute } from "../http/route";
import { storeAttachment } from "../services/uploads";

/** Upload endpoint for one private bucket. */
export const attachmentUpload = (bucket: string, can: keyof ReturnType<typeof permissions>) =>
	memberRoute({ failure: "Upload gagal. Silakan coba kembali.", can }, async ({ request, member }) => ({
		attachment: await storeAttachment(request, member, bucket),
	}));
