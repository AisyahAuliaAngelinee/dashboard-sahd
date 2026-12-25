import { reportController } from "@/server/controllers/reports";

const reports = reportController("fire");
export const GET = reports.read;
export const POST = reports.save;
export const PATCH = reports.trash;
