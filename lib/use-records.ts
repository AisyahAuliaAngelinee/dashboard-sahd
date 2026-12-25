"use client";
import useSWR from "swr";
import { usePortal } from "@/components/portal/provider";

type Source = { url: string; field: string; demoKey: (memberId: string) => string };
/** Saved lists of the portal: the API that serves them and where the local demo keeps them. */
const sources = {
	medical: { url: "/api/reports/medical", field: "reports", demoKey: () => "sahd-demo-reports" },
	fire: { url: "/api/reports/fire", field: "reports", demoKey: () => "sahd-demo-fire-reports" },
	plastic: {
		url: "/api/reports/plastic",
		field: "reports",
		demoKey: () => "sahd-demo-plastic-reports",
	},
	consents: { url: "/api/consents", field: "consents", demoKey: (id) => `sahd-consents:${id}` },
} satisfies Record<string, Source>;

/** Calls the portal API and throws the server's own message on failure. */
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
	const response = await fetch(url, init);
	const body = await response.json().catch(() => null);
	if (!response.ok) throw new Error(body?.error || "Permintaan gagal. Coba kembali.");
	return body as T;
}
export const sendJson = <T>(url: string, method: "POST" | "PATCH" | "DELETE", body: unknown) =>
	api<T>(url, {
		method,
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});

const DEMO_DELAY_MS = 420;
async function readDemo<Row>(key: string): Promise<Row[]> {
	await new Promise((resolve) => setTimeout(resolve, DEMO_DELAY_MS));
	return JSON.parse(localStorage.getItem(key) || "[]");
}
const EMPTY: never[] = [];

/**
 * One saved list, shared by every component that shows it: components on the same page share one request, and
 * returning to a page shows the previous rows at once while they refresh in the background.
 *
 * Report rows in the list carry only what the table shows. `open` returns the full record.
 */
export function useRecords<Row extends { id: string }>(
	name: keyof typeof sources,
	onError?: (message: string) => void,
) {
	const { mode, profile } = usePortal();
	const source: Source = sources[name];
	const demoKey = source.demoKey(profile.id);
	const demo = mode === "demo";
	const { data, isLoading, error, mutate } = useSWR<Row[], Error>(
		demo ? `demo:${demoKey}` : source.url,
		() =>
			demo
				? readDemo<Row>(demoKey)
				: api<Record<string, Row[]>>(source.url).then((body) => body[source.field] ?? []),
		{ focusThrottleInterval: 60_000, errorRetryCount: 2, onError: (failure) => onError?.(failure.message) },
	);
	const rows: Row[] = data ?? EMPTY;
	return {
		rows,
		loading: isLoading,
		error: error?.message ?? "",
		setRows(next: Row[]) {
			if (demo) localStorage.setItem(demoKey, JSON.stringify(next));
			void mutate(next, { revalidate: false });
		},
		open: async (row: Row): Promise<Row> =>
			demo
				? row
				: (await api<{ report: Row }>(`${source.url}?id=${encodeURIComponent(row.id)}`)).report,
	};
}
