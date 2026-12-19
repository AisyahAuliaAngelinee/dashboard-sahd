"use client";
// Dashboard charts live here so the page can load recharts on demand (next/dynamic):
// the dashboard cards and tables render first instead of waiting for the chart library.
import {
	Bar,
	BarChart,
	CartesianGrid,
	Cell,
	Pie,
	PieChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";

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

export type CasesPoint = { label: string; surgery: number; bigFire: number };

/** Stacked Surgery / Big Fire bars for the Report Overview. */
export function CasesBarChart({
	points,
	series,
	surgeryColor,
	fireColor,
}: {
	points: CasesPoint[];
	series: string;
	surgeryColor: string;
	fireColor: string;
}) {
	return (
		<ResponsiveContainer width="100%" height="100%">
			<BarChart
				data={points}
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
						fill={surgeryColor}
						maxBarSize={52}
						radius={series === "surgery" ? [8, 8, 8, 8] : [0, 0, 8, 8]}
					/>
				)}
				{series !== "surgery" && (
					<Bar
						dataKey="bigFire"
						name="Big Fire"
						stackId="cases"
						fill={fireColor}
						maxBarSize={52}
						radius={[8, 8, series === "fire" ? 8 : 0, series === "fire" ? 8 : 0]}
					/>
				)}
			</BarChart>
		</ResponsiveContainer>
	);
}

export type PerformanceBar = { label: string; count: number; color: string };

/** Member Performance donut; shows a grey ring when there are no reports. */
export function PerformancePie({
	bars,
	total,
	emptyLabel,
	animate,
}: {
	bars: PerformanceBar[];
	total: number;
	emptyLabel: string;
	animate: boolean;
}) {
	const slices = total
		? bars.filter((bar) => bar.count > 0)
		: [{ label: emptyLabel, count: 1, color: "var(--chart-grid)" }];
	return (
		<ResponsiveContainer width="100%" height="100%">
			<PieChart>
				<Pie
					data={slices}
					dataKey="count"
					nameKey="label"
					innerRadius="62%"
					outerRadius="92%"
					paddingAngle={total ? 3 : 0}
					cornerRadius={8}
					stroke="none"
					isAnimationActive={animate}>
					{slices.map((bar) => (
						<Cell key={bar.label} fill={bar.color} />
					))}
				</Pie>
				{total > 0 && <Tooltip {...tooltipStyle} />}
			</PieChart>
		</ResponsiveContainer>
	);
}
