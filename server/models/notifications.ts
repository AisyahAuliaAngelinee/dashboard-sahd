import { and, desc, eq, isNull } from "drizzle-orm";
import type { Transaction } from "../db/member-session";
import { notifications, pushSubscriptions } from "../db/schema";

export const listNotifications = (tx: Transaction, userId: string) =>
	tx
		.select()
		.from(notifications)
		.where(eq(notifications.recipient_id, userId))
		.orderBy(desc(notifications.created_at))
		.limit(50);

/** Marks unread notifications as read: all of them, or only those matching the filter. */
export async function markNotificationsRead(
	tx: Transaction,
	userId: string,
	filter: { id?: string; targetPath?: string },
) {
	await tx
		.update(notifications)
		.set({ read_at: new Date().toISOString() })
		.where(
			and(
				eq(notifications.recipient_id, userId),
				isNull(notifications.read_at),
				filter.id ? eq(notifications.id, filter.id) : undefined,
				filter.targetPath ? eq(notifications.target_path, filter.targetPath) : undefined,
			),
		);
}

const ownDevice = (userId: string, endpoint: string) =>
	and(eq(pushSubscriptions.user_id, userId), eq(pushSubscriptions.endpoint, endpoint));

export const listDevices = (tx: Transaction, userId: string) =>
	tx
		.select({ endpoint: pushSubscriptions.endpoint, enabled: pushSubscriptions.enabled })
		.from(pushSubscriptions)
		.where(eq(pushSubscriptions.user_id, userId));

export async function saveDevice(
	tx: Transaction,
	userId: string,
	{ endpoint, keys }: { endpoint: string; keys: unknown },
) {
	const updated = await tx
		.update(pushSubscriptions)
		.set({ keys, enabled: true })
		.where(ownDevice(userId, endpoint))
		.returning({ id: pushSubscriptions.id });
	if (!updated.length)
		await tx.insert(pushSubscriptions).values({ user_id: userId, endpoint, keys });
}

export async function removeDevice(tx: Transaction, userId: string, endpoint: string) {
	await tx.delete(pushSubscriptions).where(ownDevice(userId, endpoint));
}
