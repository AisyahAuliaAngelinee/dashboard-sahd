// Drizzle view of the Supabase schema. SQL files in supabase/migrations stay the source of truth: this file
// never generates migrations. It lists only columns the `authenticated` role may read, because Drizzle
// selects every listed column and Postgres rejects the query when one of them is not granted.
import { sql } from "drizzle-orm";
import {
	boolean,
	customType,
	date,
	integer,
	jsonb,
	pgTable,
	text,
	time,
	uuid,
} from "drizzle-orm/pg-core";

/** timestamptz as an ISO string, the format the browser code already sorts and slices. */
const timestamp = customType<{ data: string; driverData: string | Date }>({
	dataType: () => "timestamptz",
	fromDriver: (value) => new Date(value).toISOString(),
});
const id = () => uuid("id").primaryKey().defaultRandom();
const softDelete = () => ({
	deleted_at: timestamp("deleted_at"),
	deleted_by: uuid("deleted_by"),
	purge_after: timestamp("purge_after"),
});
const authored = () => ({
	created_by: uuid("created_by").notNull(),
	created_at: timestamp("created_at").notNull().default(sql`now()`),
	updated_at: timestamp("updated_at").notNull().default(sql`now()`),
});

export const profiles = pgTable("profiles", {
	id: uuid("id").primaryKey(),
	display_name: text("display_name").notNull(),
	role: text("role").notNull(),
	division: text("division"),
	avatar_path: text("avatar_path"),
	notifications_enabled: boolean("notifications_enabled").notNull(),
	providers: text("providers").array().notNull(),
	job_title: text("job_title"),
	teams: text("teams").array().notNull(),
	access_role: text("access_role").notNull(),
	is_active: boolean("is_active").notNull(),
	tutorial_completed_at: timestamp("tutorial_completed_at"),
	badge_number: text("badge_number"),
});

/** View: active members only. */
export const memberDirectory = pgTable("member_directory", {
	id: uuid("id").notNull(),
	display_name: text("display_name").notNull(),
	role: text("role"),
	division: text("division"),
	avatar_path: text("avatar_path"),
	providers: text("providers").array(),
	job_title: text("job_title"),
	teams: text("teams").array(),
	access_role: text("access_role"),
	badge_number: text("badge_number"),
	avatar_url: text("avatar_url"),
});

export const medicalReports = pgTable("medical_reports", {
	id: id(),
	...authored(),
	created_by_name: text("created_by_name").notNull(),
	title: text("title").notNull(),
	payment_status: text("payment_status").notNull(),
	case_title: text("case_title").notNull(),
	category: text("category").notNull(),
	draft: jsonb("draft").notNull(),
	report_text: text("report_text").notNull(),
	...softDelete(),
});

export const fireReports = pgTable("fire_reports", {
	id: id(),
	...authored(),
	created_by_name: text("created_by_name").notNull(),
	title: text("title").notNull(),
	status: text("status").notNull(),
	draft: jsonb("draft").notNull(),
	report_text: text("report_text").notNull(),
	...softDelete(),
});

export const plasticReports = pgTable("plastic_reports", {
	id: id(),
	...authored(),
	created_by_name: text("created_by_name").notNull(),
	title: text("title").notNull(),
	draft: jsonb("draft").notNull(),
	report_text: text("report_text").notNull(),
	...softDelete(),
});

export const patientConsents = pgTable("patient_consents", {
	id: id(),
	...authored(),
	created_by_name: text("created_by_name"),
	share_token: uuid("share_token").notNull().defaultRandom(),
	data: jsonb("data").notNull(),
	...softDelete(),
});

/** INSERT on announcements is granted per column, so new rows use a table that lists only those columns. */
const announcementContent = () => ({
	title: text("title").notNull(),
	subtitle: text("subtitle"),
	body_json: jsonb("body_json"),
	body_text: text("body_text"),
	attachments: jsonb("attachments").notNull(),
	status: text("status").notNull(),
	created_by: uuid("created_by"),
	published_at: timestamp("published_at"),
});
export const newAnnouncements = pgTable("announcements", announcementContent());
export const announcements = pgTable("announcements", {
	id: id(),
	...announcementContent(),
	created_by_name: text("created_by_name"),
	created_at: timestamp("created_at").notNull(),
	is_pinned: boolean("is_pinned").notNull(),
	...softDelete(),
});

export const announcementVotes = pgTable("announcement_votes", {
	announcement_id: uuid("announcement_id").notNull(),
	poll_id: uuid("poll_id").notNull(),
	user_id: uuid("user_id").notNull(),
	option_index: integer("option_index").notNull(),
});

export const pushSubscriptions = pgTable("announcement_push_subscriptions", {
	id: id(),
	user_id: uuid("user_id").notNull(),
	endpoint: text("endpoint").notNull(),
	keys: jsonb("keys").notNull(),
	enabled: boolean("enabled").notNull().default(true),
});

export const notifications = pgTable("notifications", {
	id: id(),
	recipient_id: uuid("recipient_id").notNull(),
	title: text("title").notNull(),
	body: text("body"),
	type: text("type").notNull(),
	is_mentioned: boolean("is_mentioned").notNull(),
	target_path: text("target_path").notNull(),
	read_at: timestamp("read_at"),
	created_at: timestamp("created_at").notNull(),
});

/** Guest token columns are deliberately absent: they are not readable by members. */
export const civilianConsultations = pgTable("civilian_consultations", {
	id: id(),
	name: text("name").notNull(),
	specialty: text("specialty").notNull(),
	appointment_date: date("appointment_date", { mode: "string" }).notNull(),
	appointment_time: time("appointment_time").notNull(),
	discord_id: text("discord_id"),
	discord_username: text("discord_username"),
	complaint: text("complaint").notNull(),
	created_at: timestamp("created_at").notNull(),
	completed_at: timestamp("completed_at"),
	completed_by: uuid("completed_by"),
	history_delete_at: timestamp("history_delete_at"),
	history_deleted_at: timestamp("history_deleted_at"),
});

export const consultationMessages = pgTable("consultation_messages", {
	id: id(),
	consultation_id: uuid("consultation_id").notNull(),
	sender_kind: text("sender_kind").notNull(),
	sender_id: uuid("sender_id"),
	body: text("body").notNull(),
	created_at: timestamp("created_at").notNull(),
});
