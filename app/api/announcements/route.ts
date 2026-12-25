// New announcements send device notifications after the response, so allow extra time.
export const maxDuration = 60;
export {
	read as GET,
	save as POST,
	change as PATCH,
} from "@/server/controllers/announcements";
