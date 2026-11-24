"use client";
import {
	canSeeReportPerformance,
	filterPerformanceReports,
	reportPerformance,
	type PerformanceType,
} from "@/lib/report-performance";
import { involvesMember, isReportParticipant } from "@/lib/report-involvement";
import { LocalizedView } from "@/components/portal/localized-view";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
	LineChart,
	Line,
	BarChart,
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
	Flame,
	Scissors,
	HeartPulse,
	Megaphone,
	ChevronRight,
	CalendarDays,
} from "lucide-react";
import { reportOverview, sortAppointments, type Period } from "@/lib/analytics";
import { usePortal } from "@/components/portal/provider";
import { Button } from "@/components/ui/button";
import { consultationStatus } from "@/lib/consultation-list";
import { usePreferences } from "@/components/portal/preferences";
import ReportDateRange from "@/components/portal/report-date-range";
import { ReportSelect } from "@/components/portal/report-fields";
export default function Dashboard() {
	const { t } = usePreferences();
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
	const now =
		mode === "demo"
			? "2026-10-08"
			: new Intl.DateTimeFormat("en-CA", {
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
		[series, setSeries] = useState("all");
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
			color: "#11958d",
		},
		{
			label: t("Big Fire"),
			count: performanceRow?.bigFire || 0,
			color: "#ed7c35",
		},
		{
			label: t("Others"),
			count: performanceRow?.others || 0,
			color: "#7464cc",
		},
	];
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
	const analytics = useMemo(
		() =>
			reportOverview(
				ownSurgeries,
				ownFires,
				invalid ? "week" : period,
				anchor,
				from,
				to,
			),
		[period, anchor, from, to, invalid, ownSurgeries, ownFires],
	);
	const totals = useMemo(
		() =>
			reportOverview(
				surgeries,
				bigFires,
				invalid ? "week" : period,
				anchor,
				from,
				to,
			),
		[period, anchor, from, to, invalid, surgeries, bigFires],
	);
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
	return (
		<LocalizedView>
			{
				<>
					<div className="flex justify-between gap-4 items-center">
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
						<span className="hidden md:flex items-center gap-2 muted text-xs">
							<CalendarDays size={15} />
							{mode === "demo"
								? "8 Oktober 2026 · Data demo"
								: new Date().toLocaleDateString("id-ID", {
										timeZone: "Asia/Jakarta",
										dateStyle: "long",
									})}
						</span>
					</div>
					{latest ? (
						<Link href={`/announcements/${latest.id}`} className="announcement">
							<span className="stat-icon bg-white">
								<Megaphone size={19} />
							</span>
							<span className="flex-1">
								<span className="label !text-teal-700">
									LATEST ANNOUNCEMENT
								</span>
								<h3 className="mt-1">
									<span data-no-translate>{latest.title}</span>
								</h3>
								<p className="muted text-xs mt-1">
									{latest.subtitle || latest.body.slice(0, 150)}
								</p>
							</span>
							<ChevronRight size={18} />
						</Link>
					) : (
						<div className="announcement">
							<Megaphone size={18} />
							<p className="muted text-xs">
								Belum ada announcement yang dipublikasikan.
							</p>
						</div>
					)}
					<div className="grid-stats">
						{[
							{
								title: "Big Fire",
								value: totals.fire.total,
								icon: Flame,
								detail: "Report Big Fire teratasi pada periode ini",
							},
							{
								title: "Minor Surgery",
								value: totals.surgery.minor,
								icon: Scissors,
								detail: "Operasi minor pada periode ini",
							},
							{
								title: "Major Surgery",
								value: totals.surgery.major,
								icon: HeartPulse,
								detail: "Operasi major pada periode ini",
							},
						].map((s) => (
							<div className="panel" key={s.title}>
								<div className="flex justify-between items-center">
									<p className="muted text-xs">{s.title}</p>
									<span className="stat-icon">
										<s.icon size={20} />
									</span>
								</div>
								<div className="statnum mt-2">
									{invalid ? "—" : s.value}
									<span className="text-xs font-normal muted ml-2 tracking-normal">
										cases
									</span>
								</div>
								<p className="muted text-[11px] mt-2">{s.detail}</p>
							</div>
						))}
					</div>
					<section className="panel">
						<div className="chart-head">
							<div>
								<h2>Report Overview</h2>
								<p className="muted text-xs mt-1">
									Keterlibatan Anda dalam tim Surgery dan Big Fire · WIB
								</p>
							</div>
							<div className="filters">
								{(
									[
										["all", "All time"],
										["day", "Day"],
										["week", "Week"],
										["month", "Month"],
										["year", "Year"],
										["range", "Range"],
									] as [Period, string][]
								).map(([p, l]) => (
									<button
										key={p}
										className={period === p ? "selected" : ""}
										onClick={() => setPeriod(p)}
										aria-pressed={period === p}>
										{l}
									</button>
								))}
							</div>
						</div>
						<div className="date-controls mb-5">
							<div className="filters">
								{[
									["all", "Surgery & Big Fire"],
									["surgery", "Surgery"],
									["fire", "Big Fire"],
								].map(([value, label]) => (
									<button
										key={value}
										className={series === value ? "selected" : ""}
										aria-pressed={series === value}
										onClick={() => setSeries(value)}>
										{label}
									</button>
								))}
							</div>{" "}
							{period !== "all" && period !== "range" && (
								<>
									<label
										htmlFor="anchor"
										className="muted !font-normal !text-xs">
										Tanggal acuan
									</label>
									<input
										id="anchor"
										type="date"
										required
										value={anchor}
										onChange={(e) => {
											if (e.target.value) setAnchor(e.target.value);
										}}
									/>
								</>
							)}
							{period === "range" && (
								<>
									<input
										type="date"
										aria-label="Surgery tanggal awal"
										value={from}
										onChange={(e) => setFrom(e.target.value)}
									/>
									<span className="muted">→</span>
									<input
										type="date"
										aria-label="Surgery tanggal akhir"
										value={to}
										onChange={(e) => setTo(e.target.value)}
									/>
								</>
							)}
						</div>
						{invalid ? (
							<p role="alert" className="empty text-red-600">
								Pilih rentang tanggal yang valid, maksimal 366 hari.
							</p>
						) : (
							<>
								<div
									className="h-[245px] w-full"
									aria-label="Line chart Surgery dan Big Fire">
									<ResponsiveContainer width="100%" height="100%">
										<LineChart
											data={analytics.points}
											margin={{ top: 10, right: 12, left: -24, bottom: 0 }}>
											<CartesianGrid
												stroke="#edf1f5"
												strokeDasharray="4 4"
												vertical={false}
											/>
											<XAxis
												dataKey="label"
												tickLine={false}
												axisLine={false}
												tick={{ fill: "#93a0af", fontSize: 10 }}
												minTickGap={30}
												interval={
													period === "week" ||
													period === "month" ||
													period === "year"
														? 0
														: undefined
												}
												dy={12}
											/>
											<YAxis
												allowDecimals={false}
												tickLine={false}
												axisLine={false}
												tick={{ fill: "#93a0af", fontSize: 10 }}
											/>
											<Tooltip
												contentStyle={{
													border: "1px solid #e5ebef",
													borderRadius: 12,
													fontSize: 12,
													color: "#203349",
													background: "#fff",
												}}
											/>
											{series !== "fire" && (
												<Line
													type="monotone"
													dataKey="surgery"
													name="Surgery"
													stroke="#11958d"
													strokeWidth={3}
													dot={
														analytics.points.length <= 12
															? { r: 4, fill: "#fff", strokeWidth: 2 }
															: false
													}
													activeDot={{ r: 6 }}
												/>
											)}
											{series !== "surgery" && (
												<Line
													type="monotone"
													dataKey="bigFire"
													name="Big Fire"
													stroke="#ed7c35"
													strokeWidth={3}
													dot={
														analytics.points.length <= 12
															? { r: 4, fill: "#fff", strokeWidth: 2 }
															: false
													}
													activeDot={{ r: 6 }}
												/>
											)}
										</LineChart>
									</ResponsiveContainer>
								</div>
								{!(series === "fire"
									? analytics.fire.total
									: series === "surgery"
										? analytics.surgery.total
										: analytics.fire.total + analytics.surgery.total) && (
									<p className="text-center muted text-xs mt-3">
										Tidak ada report pada periode ini.
									</p>
								)}
							</>
						)}
						<div className="flex gap-2 items-center justify-center mt-5 text-[11px] muted">
							{series !== "fire" && (
								<>
									<span className="w-2 h-2 rounded-full bg-teal-600" />
									Surgery
								</>
							)}
							{series !== "surgery" && (
								<>
									<span className="w-2 h-2 rounded-full bg-orange-500" />
									Big Fire
								</>
							)}{" "}
							· Satu report dihitung sekali
						</div>
					</section>
					{canSeeReportPerformance(profile.position) && performance && (
						<section className="panel mt-6">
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
										variant="outline"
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
								className="h-[245px] w-full"
								role="img"
								aria-label={t("Member Performance")}>
								<ResponsiveContainer width="100%" height="100%">
									<BarChart data={performanceBars}>
										<CartesianGrid strokeDasharray="3 3" vertical={false} />
										<XAxis dataKey="label" tick={{ fontSize: 11 }} />
										<YAxis allowDecimals={false} width={34} />
										<Tooltip
											contentStyle={{ background: "#fff", color: "#203349" }}
										/>
										<Bar
											dataKey="count"
											name={t("Reports")}
											maxBarSize={72}
											radius={[6, 6, 0, 0]}>
											{performanceBars.map((bar) => (
												<Cell key={bar.label} fill={bar.color} />
											))}
										</Bar>
									</BarChart>
								</ResponsiveContainer>
							</div>
							<ul className="flex flex-wrap justify-center gap-4 text-xs muted">
								{performanceBars.map((bar) => (
									<li key={bar.label}>
										{bar.label}: {bar.count}
									</li>
								))}
							</ul>
						</section>
					)}
					<section className="panel mt-6">
						<div className="flex justify-between gap-3 items-center mb-5">
							<div>
								<h2>Kasus & janji temu terbaru</h2>
								<p className="muted text-xs mt-1">
									Kelola konsultasi dan pantau jadwal pasien.
								</p>
							</div>
							<Link
								href="/consultations"
								className="text-xs text-teal-700 flex items-center gap-1">
								Lihat semua <ArrowUpRight size={14} />
							</Link>
						</div>
						<div className="date-controls mb-5">
							<input
								aria-label="Janji temu tanggal awal"
								type="date"
								value={tableFrom}
								onChange={(e) => {
									setTableFrom(e.target.value);
								}}
							/>
							<span className="muted">→</span>
							<input
								aria-label="Janji temu tanggal akhir"
								type="date"
								value={tableTo}
								onChange={(e) => {
									setTableTo(e.target.value);
								}}
							/>
							<select
								aria-label="Urutkan janji temu"
								className="ml-auto"
								value={sort}
								onChange={(e) => {
									setSort(e.target.value);
								}}>
								{[
									["newest", "Terbaru dibuat"],
									["oldest", "Terlama dibuat"],
									["soon", "Jadwal terdekat"],
									["late", "Jadwal terjauh"],
									["az", "Nama A–Z"],
									["za", "Nama Z–A"],
									["statusAsc", "Status A–Z"],
									["statusDesc", "Status Z–A"],
								].map(([v, l]) => (
									<option key={v} value={v}>
										{l}
									</option>
								))}
							</select>
						</div>
						<div className="overflow-x-auto">
							<table className="data-table">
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
												onClick={() => {
													setSort(sort === "soon" ? "late" : "soon");
												}}>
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
												onClick={() => {
													setSort(
														sort === "statusAsc" ? "statusDesc" : "statusAsc",
													);
												}}>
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
									{rows.map((a) => (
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
											<td>
												{new Date(`${a.date}T00:00:00Z`).toLocaleDateString(
													"id-ID",
													{
														day: "numeric",
														month: "short",
														year: "numeric",
														timeZone: "UTC",
													},
												)}
											</td>
											<td>
												<span
													className="badge"
													style={
														a.status === "Pending"
															? { background: "#fff6e6", color: "#b88739" }
															: a.status === "Canceled"
																? { background: "#fee2e2", color: "#b42335" }
																: { background: "#dcfce7", color: "#16834c" }
													}>
													{a.status}
												</span>
											</td>
											<td>
												<Link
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
					</section>
					<p className="muted text-[10px] text-center mt-6">
						SAHD Operations Portal · Executive Roleplay
					</p>
				</>
			}
		</LocalizedView>
	);
}
