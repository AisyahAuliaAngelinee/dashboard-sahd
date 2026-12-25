import type { SupabaseClient } from "@supabase/supabase-js";

export type StoredFile = { kind?: string; path?: string; url?: string };

const LIFETIME_SECONDS = 3600;
/** A cached link is reused only while it still works for at least this long. */
const MIN_REMAINING_MS = 10 * 60_000;
const MAX_ENTRIES = 5000;
const signed = new Map<string, { url: string; expires: number }>();

function reusable(key: string) {
	const entry = signed.get(key);
	return entry && entry.expires - Date.now() > MIN_REMAINING_MS ? entry.url : undefined;
}

/**
 * Temporary links for private files, signed in one request per bucket and reused until they are close to
 * expiry. Reuse also keeps the URL stable, so browsers can serve the image from their own cache.
 * Callers must pass only paths found in rows the member was allowed to read.
 */
export async function signPaths(client: SupabaseClient, bucket: string, paths: string[]) {
	const key = (path: string) => `${bucket}:${path}`;
	if (signed.size > MAX_ENTRIES) signed.clear();
	const missing = [...new Set(paths)].filter((path) => !reusable(key(path)));
	const urls = new Map<string, string>();
	if (missing.length) {
		const { data } = await client.storage.from(bucket).createSignedUrls(missing, LIFETIME_SECONDS);
		const expires = Date.now() + LIFETIME_SECONDS * 1000;
		for (const file of data ?? [])
			if (file.path && file.signedUrl) {
				signed.set(key(file.path), { url: file.signedUrl, expires });
				urls.set(file.path, file.signedUrl);
			}
	}
	for (const path of paths) {
		const url = urls.get(path) ?? reusable(key(path));
		if (url) urls.set(path, url);
	}
	return urls;
}

const isStored = (file: StoredFile): file is StoredFile & { path: string } =>
	typeof file.path === "string" && file.kind !== "link";

/** Adds a temporary link to every stored file; external links keep their own URL. */
export async function withLinks<T extends StoredFile>(
	client: SupabaseClient,
	bucket: string,
	files: T[],
): Promise<T[]> {
	const paths = files.flatMap((file) => (isStored(file) ? file.path : []));
	const urls = await signPaths(client, bucket, paths);
	return files.map((file) => (isStored(file) ? { ...file, url: urls.get(file.path) } : file));
}

/** Temporary links must not be saved: they expire after an hour. */
export const withoutLinks = <T extends StoredFile>(files: T[]): T[] =>
	files.map((file) => (isStored(file) ? { ...file, url: undefined } : file));
