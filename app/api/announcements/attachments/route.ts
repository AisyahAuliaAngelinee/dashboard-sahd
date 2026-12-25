import { attachmentUpload } from "@/server/controllers/uploads";

export const POST = attachmentUpload("announcement-attachments", "announcementWrite");
