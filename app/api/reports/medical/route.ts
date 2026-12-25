import { reportController } from "@/server/controllers/reports";

const reports = reportController("medical");
export const GET = reports.read;
export const POST = reports.save;
export const PATCH = reports.trash;
