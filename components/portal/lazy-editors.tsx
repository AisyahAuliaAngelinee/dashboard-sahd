"use client";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

// The rich-text editor is large and only needed inside a form, so lists and previews load without it.
const loading = () => <Skeleton className="h-40 w-full rounded-xl" />;
export const ReportEditor = dynamic(() => import("./report-editor"), { ssr: false, loading });
export const AnnouncementEditor = dynamic(() => import("./announcement-editor"), {
	ssr: false,
	loading,
});
