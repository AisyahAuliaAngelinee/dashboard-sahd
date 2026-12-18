"use client";
import {
	canSeeReportPerformance,
	filterPerformanceReports,
	reportPerformance,
	type PerformanceType,
} from "@/lib/report-performance";
import { involvesMember, isReportParticipant } from "@/lib/report-involvement";
import { LocalizedView } from "@/components/portal/localized-view";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import {
	BarChart,
	PieChart,
	Pie,
	Bar,
	Cell,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	ResponsiveContainer,
} from "recharts";
import {
	ArrowUpRight,
	Megaphone,
	ChevronLeft,
	ChevronRight,
	CalendarDays,
	ArrowRight,
} from "lucide-react";
import { reportOverview, sortAppointments, type Period } from "@/lib/analytics";
import { usePortal } from "@/components/portal/provider";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { consultationStatus } from "@/lib/consultation-list";
import { usePreferences } from "@/components/portal/preferences";
import ReportDateRange from "@/components/portal/report-date-range";
import { ReportSelect } from "@/components/portal/report-fields";

const SURGERY_COLOR = "var(--chart-surgery)";
/** Appointments shown per page in the dashboard table. */
const TABLE_PAGE_SIZE = 6;
const FIRE_COLOR = "var(--chart-fire)";

/** Recharts sets tooltip colors inline, so the shared tooltip palette is passed as props. */
const tooltipStyle = {
	wrapperClassName: "chart-tooltip",
	contentStyle: {
		background: "var(--tooltip-bg)",
		border: "1px solid var(--tooltip-border)",
		borderRadius: 10,
		boxShadow: "0 10px 26px #0d16202e",
		padding: "8px 12px",
		fontSize: 12,
	},
	labelStyle: { color: "var(--tooltip-fg)", fontWeight: 650, marginBottom: 4 },
	itemStyle: { color: "var(--tooltip-fg)", padding: 0 },
};

const periods: [Period, string][] = [
	["all", "All time"],
	["day", "Day"],
	["week", "Week"],
	["month", "Month"],
	["year", "Year"],
	["range", "Range"],
];

const sorts = [
	["newest", "Terbaru dibuat"],
	["oldest", "Terlama dibuat"],
	["soon", "Jadwal terdekat"],
	["late", "Jadwal terjauh"],
	["az", "Nama A–Z"],
	["za", "Nama Z–A"],
	["statusAsc", "Status A–Z"],
	["statusDesc", "Status Z–A"],
];

/** The same day in the previous period, so the headline card can show a trend. */
function previousAnchor(anchor: string, period: Period) {
	const date = new Date(`${anchor}T00:00:00Z`);
	if (Number.isNaN(date.getTime())) return null;
	if (period === "day") date.setUTCDate(date.getUTCDate() - 1);
	else if (period === "week") date.setUTCDate(date.getUTCDate() - 7);
	else if (period === "month") date.setUTCMonth(date.getUTCMonth() - 1);
	else if (period === "year") date.setUTCFullYear(date.getUTCFullYear() - 1);
	else return null;
	return date.toISOString().slice(0, 10);
}

const toDate = (value: string) => {
	const [y, m, d] = value.split("-").map(Number);
	return new Date(y, (m || 1) - 1, d || 1);
};
const toKey = (date: Date) =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const initials = (name: string) =>
	name
		.split(" ")
		.filter(Boolean)
		.slice(0, 2)
		.map((part) => part[0])
		.join("")
		.toUpperCase();

function StatusBadge({ status }: { status: string }) {
	const tone =
		status === "Pending"
			? "pending"
			: status === "Canceled"
				? "canceled"
				: "done";
	return (
		<span className="status-pill" data-tone={tone}>
			{status}
		</span>
	);
}

export default function Dashboard() {
	const { t, language } = usePreferences();
	const reducedMotion = useReducedMotion();
	const {
		members,
		profile,
		mode,
		appointments,
		surgeries,
		bigFires,
		announcements,
		performance,
	} = usePortal();
	const latest = announcements[0];
	const now = new Intl.DateTimeFormat("en-CA", {
					timeZone: "Asia/Jakarta",
					year: "numeric",
					month: "2-digit",
					day: "2-digit",
				}).format(new Date());
	const [period, setPeriod] = useState<Period>("week"),
		[anchor, setAnchor] = useState(now),
		[from, setFrom] = useState(now.slice(0, 7) + "-01"),
		[to, setTo] = useState(now),
		[tableFrom, setTableFrom] = useState(""),
		[tableTo, setTableTo] = useState(""),
		[sort, setSort] = useState("newest"),
		[tablePage, setTablePage] = useState(1),
		[series, setSeries] = useState("all"),
		[day, setDay] = useState<Date | undefined>(),
		[month, setMonth] = useState<Date>(() => toDate(now));
	// The calendar formats dates with the browser's locale and time zone, so it renders after hydration.
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);
	const invalid =
		period === "range" &&
		(!from ||
			!to ||
			from > to ||
			new Date(to).getTime() - new Date(from).getTime() > 366 * 86400000);
	const [performanceMember, setPerformanceMember] = useState(profile.id);
	const [performanceType, setPerformanceType] =
		useState<PerformanceType>("all");
	const [performanceFrom, setPerformanceFrom] = useState(""),
		[performanceTo, setPerformanceTo] = useState("");
	const performanceRow = useMemo(() => {
		if (!performance || !canSeeReportPerformance(profile.position)) return;
		const filtered = filterPerformanceReports(performance, {
			type: performanceType,
			from: performanceFrom,
			to: performanceTo,
		});
		return reportPerformance(
			members,
			filtered.surgery,
			filtered.bigFire,
			filtered.others,
		).find((row) => row.id === performanceMember);
	}, [
		performance,
		profile.position,
		performanceType,
		performanceFrom,
		performanceTo,
		members,
		performanceMember,
	]);
	const performanceBars = [
		{
			label: t("Major & Minor Surgery"),
			count: performanceRow?.surgery || 0,
			color: SURGERY_COLOR,
		},
		{
			label: t("Big Fire"),
			count: performanceRow?.bigFire || 0,
			color: FIRE_COLOR,
		},
		{
			label: t("Others"),
			count: performanceRow?.others || 0,
			color: "var(--chart-other)",
		},
	];
	const performanceTotal = performanceBars.reduce((sum, bar) => sum + bar.count, 0);
	const showPerformance = canSeeReportPerformance(profile.position) && !!performance;
	const ownSurgeries = useMemo(
		() =>
			surgeries.filter((report) =>
				involvesMember(report, profile, members, false),
			),
		[surgeries, profile, members],
	);
	const ownFires = useMemo(
		() => bigFires.filter((report) => isReportParticipant(report, profile.id)),
		[bigFires, profile.id],
	);
	const activePeriod = invalid ? "week" : period;
	const analytics = useMemo(
		() => reportOverview(ownSurgeries, ownFires, activePeriod, anchor, from, to),
		[activePeriod, anchor, from, to, ownSurgeries, ownFires],
	);
	const totals = useMemo(
		() => reportOverview(surgeries, bigFires, activePeriod, anchor, from, to),
		[activePeriod, anchor, from, to, surgeries, bigFires],
	);
	const trend = useMemo(() => {
		const previous = previousAnchor(anchor, activePeriod);
		if (!previous) return null;
		const before = reportOverview(
			surgeries,
			bigFires,
			activePeriod,
			previous,
			from,
			to,
		);
		const was = before.surgery.total + before.fire.total;
		const current = totals.surgery.total + totals.fire.total;
		if (!was) return current ? { label: `+${current}`, up: true } : null;
		const change = Math.round(((current - was) / was) * 100);
		return { label: `${change >= 0 ? "+" : ""}${change}%`, up: change >= 0 };
	}, [anchor, activePeriod, from, to, surgeries, bigFires, totals]);
	const rows = useMemo(
		() =>
			sortAppointments(
				appointments
					.filter(
						(a) =>
							(!tableFrom || a.date >= tableFrom) &&
							(!tableTo || a.date <= tableTo),
					)
					.map((a) => ({ ...a, status: consultationStatus(a.status) })),
				sort,
			),
		[tableFrom, tableTo, sort, appointments],
	);
	const tablePages = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE));
	const currentTablePage = Math.min(tablePage, tablePages);
	const pagedRows = rows.slice((currentTablePage - 1) * TABLE_PAGE_SIZE, currentTablePage * TABLE_PAGE_SIZE);
	// A new filter or sort starts again from the first page.
	useEffect(() => setTablePage(1), [tableFrom, tableTo, sort]);
	const booked = useMemo(
		() => [...new Set(appointments.map((a) => a.date))].map(toDate),
		[appointments],
	);
	const agenda = useMemo(() => {
		const list = appointments.map((a) => ({
			...a,
			status: consultationStatus(a.status),
		}));
		if (day) {
			const key = toKey(day);
			return list.filter((a) => a.date === key);
		}
		const upcoming = list
			.filter((a) => a.date >= now)
			.sort((a, b) => a.date.localeCompare(b.date));
		return (upcoming.length ? upcoming : sortAppointments(list, "newest")).slice(
			0,
			5,
		);
	}, [appointments, day, now]);
	const hour = Number(
		new Intl.DateTimeFormat("en-GB", {
			timeZone: "Asia/Jakarta",
			hour: "numeric",
			hourCycle: "h23",
		}).format(new Date()),
	);
	const greeting =
		hour < 11
			? "Selamat pagi"
			: hour < 15
				? "Selamat siang"
				: hour < 18
					? "Selamat sore"
					: "Selamat malam";
	const locale = language === "id" ? "id-ID" : "en-US";
	const formatDate = (value: string) =>
		new Date(`${value}T00:00:00Z`).toLocaleDateString(locale, {
			day: "numeric",
			month: "short",
			year: "numeric",
			timeZone: "UTC",
		});
	const periodLabel = t(periods.find(([p]) => p === activePeriod)?.[1] || "");
	const kpis = [
		{
			title: "Total cases",
			value: totals.surgery.total + totals.fire.total,
			href: "/reports/medical",
			caption: trend ? `${trend.label} ${t("vs previous period")}` : periodLabel,
			trend,
		},
		{
			title: "Big Fire",
			value: totals.fire.total,
			href: "/reports/fire/big-fire",
			caption: "Report Big Fire teratasi pada periode ini",
		},
		{
			title: "Minor Surgery",
			value: totals.surgery.minor,
			href: "/reports/medical",
			caption: "Operasi minor pada periode ini",
		},
		{
			title: "Major Surgery",
			value: totals.surgery.major,
			href: "/reports/medical",
			caption: "Operasi major pada periode ini",
		},
	];
	const container: Variants = {
		hidden: {},
		show: { transition: { staggerChildren: reducedMotion ? 0 : 0.06 } },
	};
	const item: Variants = {
		hidden: reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 },
		show: {
			opacity: 1,
			y: 0,
			transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
		},
	};
	const chartEmpty = !(series === "fire"
		? analytics.fire.total
		: series === "surgery"
			? analytics.surgery.total
			: analytics.fire.total + analytics.surgery.total);
	return (
		<LocalizedView>
			<motion.div
				className="dash"
				variants={container}
				initial="hidden"
				animate="show">
				<motion.div variants={item} className="dash-hero">
					<div>
						<p className="label mb-2">YOUR DAILY OVERVIEW</p>
						<h1>
							{greeting},{" "}
							<span data-no-translate>{profile.name.split(" ")[0]}</span>{" "}
							<span className="text-xl">👋</span>
						</h1>
						<p className="muted text-xs mt-2">
							Semua aktivitas tim, dalam satu workspace.
						</p>
					</div>
					{mode === "demo" && (
						<span className="dash-chip">
							<CalendarDays size={15} />Data demo · fiktif
						</span>
					)}
				</motion.div>

				<motion.div variants={item}>
					{latest ? (
						<Link href={`/announcements/${latest.id}`} className="announcement">
							<span className="stat-icon">
								<Megaphone size={19} />
							</span>
							<span className="flex-1 min-w-0">
								<span className="label">LATEST ANNOUNCEMENT</span>
								<h3 className="mt-1">
									<span data-no-translate>{latest.title}</span>
								</h3>
								<p className="muted text-xs mt-1 line-clamp-2">
									{latest.subtitle || latest.body.slice(0, 150)}
								</p>
							</span>
							<span className="dash-arrow" aria-hidden>
								<ChevronRight size={18} />
							</span>
						</Link>
					) : (
						<div className="announcement">
							<span className="stat-icon">
								<Megaphone size={18} />
							</span>
							<p className="muted text-xs">
								Belum ada announcement yang dipublikasikan.
							</p>
						</div>
					)}
				</motion.div>

				<div className="dash-kpis">
					{kpis.map((kpi, index) => (
						<motion.div
							key={kpi.title}
							variants={item}
							whileHover={reducedMotion ? undefined : { y: -3 }}
							className="kpi-card"
							data-featured={index === 0 || undefined}>
							<div className="kpi-head">
								<p>{t(kpi.title)}</p>
								<Link
									href={kpi.href}
									className="dash-arrow"
									aria-label={`${t("Open")} ${t(kpi.title)}`}>
									<ArrowUpRight size={18} />
								</Link>
							</div>
							<div className="kpi-value">
								<strong>{invalid ? "—" : kpi.value}</strong>
								<span>cases</span>
							</div>
							<p
								className="kpi-caption"
								data-trend={
									kpi.trend ? (kpi.trend.up ? "up" : "down") : undefined
								}>
								{kpi.caption}
							</p>
						</motion.div>
					))}
				</div>

				<div className="dash-grid" data-performance={showPerformance || undefined}>
					<motion.section variants={item} className="panel dash-chart">
						<div className="dash-card-head">
							<div>
								<h2>Report Overview</h2>
								<p className="muted text-xs mt-1">
									Keterlibatan Anda dalam tim Surgery dan Big Fire · WIB
								</p>
							</div>
							<ReportSelect
								label="Periode"
								value={period}
								onChange={(value) => setPeriod((value || "week") as Period)}
								items={periods.map(([value, label]) => ({
									value,
									label: t(label),
								}))}
								className="dash-period"
							/>
						</div>
						<div className="dash-toolbar">
							<Tabs value={series} onValueChange={(v) => setSeries(String(v))}>
								<TabsList className="dash-tabs" aria-label="Seri chart">
									{[
										["all", "Surgery & Big Fire"],
										["surgery", "Surgery"],
										["fire", "Big Fire"],
									].map(([value, label]) => (
										<TabsTrigger key={value} value={value}>
											{label}
										</TabsTrigger>
									))}
								</TabsList>
							</Tabs>
							{period !== "all" && period !== "range" && (
								<label className="dash-date">
									<span>Tanggal acuan</span>
									<input
										type="date"
										required
										value={anchor}
										onChange={(e) => {
											if (e.target.value) setAnchor(e.target.value);
										}}
									/>
								</label>
							)}
							{period === "range" && (
								<div className="dash-date">
									<input
										type="date"
										aria-label="Surgery tanggal awal"
										value={from}
										onChange={(e) => setFrom(e.target.value)}
									/>
									<ArrowRight size={14} className="muted" />
									<input
										type="date"
										aria-label="Surgery tanggal akhir"
										value={to}
										onChange={(e) => setTo(e.target.value)}
									/>
								</div>
							)}
						</div>
						{invalid ? (
							<p role="alert" className="empty text-red-600">
								Pilih rentang tanggal yang valid, maksimal 366 hari.
							</p>
						) : (
							<div
								className="dash-chart-plot"
								role="img"
								aria-label="Bar chart Surgery dan Big Fire">
								<ResponsiveContainer width="100%" height="100%">
									<BarChart
										data={analytics.points}
										margin={{ top: 10, right: 8, left: -24, bottom: 0 }}
										barCategoryGap="22%">
										<CartesianGrid
											stroke="var(--chart-grid)"
											strokeDasharray="4 4"
											vertical={false}
										/>
										<XAxis
											dataKey="label"
											tickLine={false}
											axisLine={false}
											tick={{ fill: "var(--chart-tick)", fontSize: 11 }}
											minTickGap={16}
											dy={10}
										/>
										<YAxis
											allowDecimals={false}
											tickLine={false}
											axisLine={false}
											tick={{ fill: "var(--chart-tick)", fontSize: 11 }}
										/>
										<Tooltip
											cursor={{ fill: "var(--chart-cursor)", radius: 10 }}
											{...tooltipStyle}
										/>
										{series !== "fire" && (
											<Bar
												dataKey="surgery"
												name="Surgery"
												stackId="cases"
												fill={SURGERY_COLOR}
												maxBarSize={52}
												radius={series === "surgery" ? [8, 8, 8, 8] : [0, 0, 8, 8]}
											/>
										)}
										{series !== "surgery" && (
											<Bar
												dataKey="bigFire"
												name="Big Fire"
												stackId="cases"
												fill={FIRE_COLOR}
												maxBarSize={52}
												radius={[8, 8, series === "fire" ? 8 : 0, series === "fire" ? 8 : 0]}
											/>
										)}
									</BarChart>
								</ResponsiveContainer>
								{chartEmpty && (
									<p className="dash-chart-empty muted text-xs">
										Tidak ada report pada periode ini.
									</p>
								)}
							</div>
						)}
						<div className="dash-legend">
							{series !== "fire" && (
								<span>
									<i style={{ background: SURGERY_COLOR }} />
									Surgery
								</span>
							)}
							{series !== "surgery" && (
								<span>
									<i style={{ background: FIRE_COLOR }} />
									Big Fire
								</span>
							)}
							<span className="muted">· Satu report dihitung sekali</span>
						</div>
					</motion.section>

					<motion.aside variants={item} className="panel dash-calendar">
						{mounted ? (
						<Calendar
							mode="single"
							selected={day}
							onSelect={setDay}
							month={month}
							onMonthChange={setMonth}
							modifiers={{ booked }}
							modifiersClassNames={{ booked: "day-booked" }}
							className="dash-calendar-picker"
						/>
						) : (
							<Skeleton className="dash-calendar-skeleton" />
						)}
						<div className="dash-agenda-head">
							<h3>
								{day
									? day.toLocaleDateString(locale, {
											day: "numeric",
											month: "long",
										})
									: t("Upcoming")}
							</h3>
							{day && (
								<Button
									variant="ghost"
									size="xs"
									onClick={() => setDay(undefined)}>
									{t("Reset")}
								</Button>
							)}
						</div>
						<ul className="dash-agenda">
							{agenda.map((a) => (
								<li key={a.id}>
									<Link href={`/consultations/${a.id}`}>
										<span className="dash-agenda-avatar" aria-hidden>
											{initials(a.name)}
										</span>
										<span className="min-w-0 flex-1">
											<b data-no-translate>{a.name}</b>
											<small data-no-translate>{a.complaint}</small>
										</span>
										<span className="dash-agenda-meta">
											<StatusBadge status={a.status} />
											<small>{formatDate(a.date)}</small>
										</span>
									</Link>
								</li>
							))}
						</ul>
						{!agenda.length && (
							<p className="empty !py-6">Tidak ada janji temu pada tanggal ini.</p>
						)}
					</motion.aside>

					<motion.section variants={item} className="panel dash-appointments">
						<div className="dash-card-head">
							<div>
								<h2>Kasus & janji temu terbaru</h2>
								<p className="muted text-xs mt-1">
									Kelola konsultasi dan pantau jadwal pasien.
								</p>
							</div>
							<Button asChild variant="ghost" size="sm" className="dash-see-all">
								<Link href="/consultations">
									{t("See all")} <ArrowUpRight size={14} />
								</Link>
							</Button>
						</div>
						<div className="dash-toolbar">
							<div className="dash-date">
								<input
									aria-label="Janji temu tanggal awal"
									type="date"
									value={tableFrom}
									onChange={(e) => setTableFrom(e.target.value)}
								/>
								<ArrowRight size={14} className="muted" />
								<input
									aria-label="Janji temu tanggal akhir"
									type="date"
									value={tableTo}
									onChange={(e) => setTableTo(e.target.value)}
								/>
							</div>
							<ReportSelect
								label="Urutkan janji temu"
								value={sort}
								onChange={(value) => setSort(value || "newest")}
								items={sorts.map(([value, label]) => ({ value, label }))}
								className="dash-sort-select"
							/>
						</div>
						<div className="overflow-x-auto">
							<table className="data-table dash-table">
								<thead>
									<tr>
										<th>Pasien / Kasus</th>
										<th>Dokter tujuan</th>
										<th
											aria-sort={
												sort === "soon"
													? "ascending"
													: sort === "late"
														? "descending"
														: "none"
											}>
											<button
												className="dashboard-sort"
												onClick={() => setSort(sort === "soon" ? "late" : "soon")}>
												Jadwal{" "}
												{sort === "soon" ? "↑" : sort === "late" ? "↓" : "↕"}
											</button>
										</th>
										<th
											aria-sort={
												sort === "statusAsc"
													? "ascending"
													: sort === "statusDesc"
														? "descending"
														: "none"
											}>
											<button
												className="dashboard-sort"
												onClick={() =>
													setSort(
														sort === "statusAsc" ? "statusDesc" : "statusAsc",
													)
												}>
												Status{" "}
												{sort === "statusAsc"
													? "↑"
													: sort === "statusDesc"
														? "↓"
														: "↕"}
											</button>
										</th>
										<th />
									</tr>
								</thead>
								<tbody>
									{pagedRows.map((a) => (
										<tr key={a.id}>
											<td>
												<b>
													<span data-no-translate>{a.name}</span>
												</b>
												<small>
													<span data-no-translate>{a.complaint}</span>
												</small>
											</td>
											<td>{a.doctor}</td>
											<td>{formatDate(a.date)}</td>
											<td>
												<StatusBadge status={a.status} />
											</td>
											<td>
												<Link
													className="dash-row-link"
													aria-label={`Buka consultation ${a.name}`}
													href={`/consultations/${a.id}`}>
													<ArrowUpRight size={15} />
												</Link>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						{!rows.length && (
							<p className="empty">Tidak ada janji temu pada rentang ini.</p>
						)}
						{rows.length > TABLE_PAGE_SIZE && (
							<nav className="dash-pagination" aria-label={t("Appointment pages")}>
								<span className="muted text-xs">
									{(currentTablePage - 1) * TABLE_PAGE_SIZE + 1}–{Math.min(currentTablePage * TABLE_PAGE_SIZE, rows.length)} / {rows.length}
								</span>
								<div className="dash-pagination-pages">
									<Button
										variant="outline"
										size="icon-sm"
										aria-label={t("Previous")}
										disabled={currentTablePage <= 1}
										onClick={() => setTablePage(currentTablePage - 1)}>
										<ChevronLeft size={15} />
									</Button>
									{Array.from({ length: tablePages }, (_, i) => i + 1).map((page) => (
										<Button
											key={page}
											variant={page === currentTablePage ? "default" : "ghost"}
											size="icon-sm"
											aria-current={page === currentTablePage ? "page" : undefined}
											onClick={() => setTablePage(page)}>
											{page}
										</Button>
									))}
									<Button
										variant="outline"
										size="icon-sm"
										aria-label={t("Next")}
										disabled={currentTablePage >= tablePages}
										onClick={() => setTablePage(currentTablePage + 1)}>
										<ChevronRight size={15} />
									</Button>
								</div>
							</nav>
						)}
					</motion.section>

					{showPerformance && (
						<motion.section variants={item} className="panel dash-performance">
							<div>
								<h2>Member Performance</h2>
								<p className="muted text-xs">
									Keterlibatan tim Surgery dan laporan lain per anggota
								</p>
								<div className="member-performance-filters">
									<ReportSelect
										label="Select member"
										value={performanceMember}
										onChange={setPerformanceMember}
										items={members.map((member) => ({
											value: member.id,
											label: member.name,
										}))}
									/>
									<ReportSelect
										label="Report type"
										value={performanceType}
										onChange={(v) => setPerformanceType(v as PerformanceType)}
										items={[
											{ value: "all", label: "All report types" },
											{ value: "major", label: "Major Surgery" },
											{ value: "minor", label: "Minor Surgery" },
											{ value: "bigFire", label: "Big Fire" },
											{ value: "others", label: "Others" },
										]}
									/>
									<ReportDateRange
										from={performanceFrom}
										to={performanceTo}
										onChange={(start, end) => {
											setPerformanceFrom(start);
											setPerformanceTo(end);
										}}
									/>
									<Button
										variant="link"
										size="sm"
										className="dash-reset-link"
										onClick={() => {
											setPerformanceType("all");
											setPerformanceFrom("");
											setPerformanceTo("");
										}}>
										Reset
									</Button>
								</div>
							</div>
							<div
								className="dash-pie"
								role="img"
								aria-label={`${t("Member Performance")}: ${performanceBars.map((bar) => `${bar.label} ${bar.count}`).join(", ")}`}>
								<ResponsiveContainer width="100%" height="100%">
									<PieChart>
										<Pie
											data={
												performanceTotal
													? performanceBars.filter((bar) => bar.count > 0)
													: [{ label: t("No reports"), count: 1, color: "var(--chart-grid)" }]
											}
											dataKey="count"
											nameKey="label"
											innerRadius="62%"
											outerRadius="92%"
											paddingAngle={performanceTotal ? 3 : 0}
											cornerRadius={8}
											stroke="none"
											isAnimationActive={!reducedMotion}>
											{(performanceTotal
												? performanceBars.filter((bar) => bar.count > 0)
												: [{ label: "empty", color: "var(--chart-grid)" }]
											).map((bar) => (
												<Cell key={bar.label} fill={bar.color} />
											))}
										</Pie>
										{performanceTotal > 0 && <Tooltip {...tooltipStyle} />}
									</PieChart>
								</ResponsiveContainer>
								<div className="dash-pie-center" aria-hidden>
									<strong>{performanceTotal}</strong>
									<span>{t("Reports")}</span>
								</div>
							</div>
							<ul className="dash-pie-legend">
								{performanceBars.map((bar) => (
									<li key={bar.label}>
										<i style={{ background: bar.color }} />
										<span>{bar.label}</span>
										<b>{bar.count}</b>
									</li>
								))}
							</ul>
						</motion.section>
					)}
				</div>
				<p className="muted text-[10px] text-center mt-6">
					SAHD Operations Portal · Executive Roleplay
				</p>
			</motion.div>
		</LocalizedView>
	);
}
