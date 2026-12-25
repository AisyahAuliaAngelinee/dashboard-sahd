import { reportController } from "@/server/controllers/reports";

const reports = reportController("plastic");
export const GET = reports.read;
export const POST = reports.save;
export const PATCH = reports.trash;
