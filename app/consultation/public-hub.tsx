"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
	ArrowLeft,
	CalendarClock,
	Check,
	ChevronDown,
	ChevronRight,
	Copy,
	Languages,
	MessageCircle,
	SquarePen,
	Stethoscope,
	X,
} from "lucide-react";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogTitle,
	DialogDescription,
} from "@/components/ui/dialog";
import { specialtyLabel } from "@/lib/civilian-consultation";
import {
	CONSULTATION_EVENT,
	consultationIntent,
} from "./consultation-launcher";
// Loaded on demand: the form pulls in the date picker and the chat pulls in supabase-js,
// which every public page would otherwise download before a visitor opens either.
const loadForm = () => import("./public-form");
const CivilianConsultationForm = dynamic(loadForm, {
	ssr: false,
	loading: () => <div className="messaging-loading" aria-busy="true" />,
});
const ConsultationChat = dynamic(
	() => import("@/components/portal/consultation-chat"),
	{
		ssr: false,
		loading: () => <div className="messaging-loading" aria-busy="true" />,
	},
);
type Conversation = {
	id: string;
	name: string;
	specialty: string;
	date: string;
	time: string;
	doctors: string[];
	unread: number;
	expiresAt: string | null;
	completedAt?: string | null;
	historyDeleteAt?: string | null;
};
type HubError = "" | "restore" | "select" | "clear";
/** "2026-12-20", "19:30:00" -> "Sun, 20 Dec 2026 · 19:30 WIB" (date is a calendar day, so format it in UTC). */
function schedule(date: string, time: string, language: "en" | "id") {
	const [y, m, d] = date.split("-").map(Number);
	const day =
		y && m && d
			? new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en-GB", {
					weekday: "short",
					day: "numeric",
					month: "short",
					year: "numeric",
					timeZone: "UTC",
				}).format(new Date(Date.UTC(y, m - 1, d)))
			: date;
	return `${day} · ${time.slice(0, 5)} WIB`;
}
export default function PublicConsultationHub() {
	const [language, setLanguage] = useState<"en" | "id">("en"),
		[form, setForm] = useState(false),
		[open, setOpen] = useState(false),
		[rows, setRows] = useState<Conversation[]>([]),
		[selected, setSelected] = useState<Conversation | null>(null),
		[secret, setSecret] = useState(""),
		[copied, setCopied] = useState(false),
		[confirmClear, setConfirmClear] = useState(false),
		[error, setError] = useState<HubError>(""),
		[busy, setBusy] = useState(false);
	const secretInput = useRef<HTMLInputElement>(null);
	const pollState = useRef({ open, count: rows.length });
	pollState.current = { open, count: rows.length };
	const t = (en: string, id: string) => (language === "id" ? id : en);
	async function refresh(): Promise<Conversation[] | null> {
		try {
			const r = await fetch("/api/public/consultation-chat?view=inbox", {
				cache: "no-store",
				headers: { "X-Sahd-Background": "1" },
			});
			if (!r.ok) return null;
			const b = await r.json();
			const list: Conversation[] = b.conversations;
			setRows(list);
			setSelected((old) =>
				old ? list.find((c) => c.id === old.id) || null : null,
			);
			return list;
		} catch {
			return null;
		}
	}
	useEffect(() => {
		const sync = () => {
			try {
				setLanguage(
					localStorage.getItem("sahd-language") === "id" ? "id" : "en",
				);
			} catch {}
		};
		sync();
		window.addEventListener("storage", sync);
		// Navbar link, floating icon and CTAs all arrive here (see consultation-launcher).
		const show = (event: Event) => {
			if (consultationIntent(event) === "request") setForm(true);
			else {
				setForm(false);
				setOpen(true);
			}
		};
		window.addEventListener(CONSULTATION_EVENT, show);
		// No "active" guard on the restore result: under StrictMode the first run consumes the
		// #access token, so dropping its result would lose the restored chat and any error.
		async function start() {
			const token = new URLSearchParams(location.hash.slice(1)).get("access");
			let restoredId = "";
			if (token) {
				history.replaceState(null, "", location.pathname + location.search);
				setOpen(true);
				try {
					const r = await fetch("/api/public/consultation-chat", {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({ action: "restore", token }),
					});
					if (!r.ok) throw Error();
					restoredId = (await r.json()).id || "";
				} catch {
					setError("restore");
				}
			} else if (location.pathname === "/consultation") setForm(true);
			else if (location.pathname === "/consultation/dashboard") setOpen(true);
			const list = await refresh();
			// A private link opens its own chat; the restore already made it the active session.
			const restored = list?.find((c) => c.id === restoredId);
			if (restored) setSelected(restored);
		}
		void start();
		// Visitors without consultations never poll; a closed panel only needs the unread
		// badge (every 30 s); an open panel refreshes every 10 s.
		let tick = 0;
		const timer = setInterval(() => {
			tick++;
			if (document.visibilityState !== "visible") return;
			const { open: panelOpen, count } = pollState.current;
			if (panelOpen || (count > 0 && tick % 3 === 0)) void refresh();
		}, 10000);
		return () => {
			clearInterval(timer);
			window.removeEventListener(CONSULTATION_EVENT, show);
			window.removeEventListener("storage", sync);
		};
	}, []);
	// Warm the form chunk once the panel is open, so "New consultation" opens instantly.
	useEffect(() => {
		if (open) void loadForm();
	}, [open]);
	async function choose(c: Conversation) {
		if (busy) return;
		setBusy(true);
		try {
			const r = await fetch("/api/public/consultation-chat", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "select", id: c.id }),
			});
			if (!r.ok) throw Error();
			setSelected(c);
			// Opening the chat reads it: the red dot goes at once (the chat also reports the read).
			setRows((old) =>
				old.map((row) => (row.id === c.id ? { ...row, unread: 0 } : row)),
			);
			setConfirmClear(false);
			setError("");
		} catch {
			setError("select");
		} finally {
			setBusy(false);
		}
	}
	async function clearAccess() {
		try {
			const r = await fetch("/api/public/consultation-chat", {
				method: "DELETE",
			});
			if (!r.ok) throw Error();
			setRows([]);
			setSelected(null);
			setSecret("");
			setConfirmClear(false);
			setError("");
		} catch {
			setError("clear");
		}
	}
	async function copySecret() {
		try {
			await navigator.clipboard.writeText(secret);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch {
			// Clipboard can be blocked (http, permissions): leave the link selected for manual copy.
			secretInput.current?.select();
		}
	}
	function toggleLanguage() {
		const next = language === "en" ? "id" : "en";
		setLanguage(next);
		document.documentElement.lang = next;
		try {
			localStorage.setItem("sahd-language", next);
		} catch {}
		window.dispatchEvent(new Event("sahd-public-language"));
	}
	// Only running chats notify; a completed chat can no longer change.
	const pending = (c: Conversation) => !c.completedAt && c.unread > 0;
	const unread = rows.reduce((n, c) => n + (pending(c) ? c.unread : 0), 0);
	const doctorBadges = (doctors: string[]) =>
		doctors.length > 0 && (
			<span className="messaging-doctors">
				{doctors.map((name) => (
					<span key={name} className="messaging-doctor-badge">
						{name}
					</span>
				))}
			</span>
		);
	const errorText =
		error === "restore"
			? t(
					"This private link is invalid or the chat history has expired.",
					"Tautan rahasia tidak valid atau masa penyimpanan chat telah berakhir.",
				)
			: error === "select"
				? t(
						"This consultation could not be opened. Please try again.",
						"Konsultasi ini belum dapat dibuka. Silakan coba lagi.",
					)
				: t(
						"Access could not be cleared. Check your connection and try again.",
						"Akses belum dapat dihapus. Periksa koneksi lalu coba lagi.",
					);
	return (
		<>
			<Dialog open={form} onOpenChange={setForm}>
				<DialogContent
					showCloseButton={false}
					className="civilian-form-dialog public-consultation">
					{/* Same layout as portal dialogs: kicker, title, muted description, actions top-right. */}
					<div className="consult-dialog-head">
						<div>
							<span className="consult-kicker">
								<Stethoscope size={14} aria-hidden="true" />
								SAHD · {t("Private consultation", "Konsultasi privat")}
							</span>
							<DialogTitle>
								{t("Request a consultation", "Ajukan konsultasi")}
							</DialogTitle>
							<DialogDescription>
								{t(
									"Choose your specialist and preferred appointment. Your care team will confirm the schedule in private chat.",
									"Pilih spesialis dan jadwal konsultasi. Tim dokter akan mengonfirmasi jadwal melalui chat privat.",
								)}
							</DialogDescription>
						</div>
						<div className="consult-head-actions">
							<button
								className="consult-lang"
								type="button"
								onClick={toggleLanguage}
								title={language === "en" ? "Bahasa Indonesia" : "English"}
								aria-label={
									language === "en"
										? "Ganti ke Bahasa Indonesia"
										: "Switch to English"
								}>
								<Languages size={15} aria-hidden="true" />
								{language === "en" ? "ID" : "EN"}
							</button>
							<DialogClose
								className="consult-close"
								aria-label={t("Close", "Tutup")}>
								<X size={18} />
							</DialogClose>
						</div>
					</div>
					<CivilianConsultationForm
						language={language}
						onCancel={() => setForm(false)}
						onSuccess={(token) => {
							setForm(false);
							setOpen(true);
							setSelected(null);
							setError("");
							setCopied(false);
							setSecret(
								location.origin + "/consultation/dashboard#access=" + token,
							);
							// Add the new chat to this device's inbox next to the earlier ones (the chat route
							// owns the inbox cookie), then reload the list.
							void fetch("/api/public/consultation-chat", {
								method: "POST",
								headers: { "Content-Type": "application/json" },
								body: JSON.stringify({ action: "restore", token }),
							})
								.catch(() => undefined)
								.finally(() => void refresh());
						}}
					/>
				</DialogContent>
			</Dialog>
			<aside
				className={
					"civilian-messaging" +
					(open ? " is-open" : "") +
					(open && selected ? " is-chat" : "")
				}
				aria-label={t("Consultation messaging", "Pesan konsultasi")}
				onKeyDown={(e) => {
					if (e.key === "Escape" && open) {
						e.stopPropagation();
						setOpen(false);
					}
				}}>
				{open ? (
					<div className="messaging-heading">
						<span className="messaging-avatar" aria-hidden="true">
							<MessageCircle size={18} />
						</span>
						<span className="messaging-title">
							{t("Messaging", "Pesan")}
							<small>
								{t(
									"Private chat with SAHD doctors",
									"Chat privat dengan dokter SAHD",
								)}
							</small>
						</span>
						{unread > 0 && (
							<span
								className="messaging-unread"
								aria-label={t(`${unread} unread`, `${unread} belum dibaca`)}>
								{unread}
							</span>
						)}
						<button
							className="messaging-icon-button messaging-language"
							onClick={toggleLanguage}
							title={language === "en" ? "Bahasa Indonesia" : "English"}
							aria-label={
								language === "en"
									? "Ganti ke Bahasa Indonesia"
									: "Switch to English"
							}>
							<Languages size={15} aria-hidden="true" />
							{language === "en" ? "ID" : "EN"}
						</button>
						<button
							className="messaging-icon-button"
							onClick={() => setOpen(false)}
							aria-expanded
							aria-controls="civilian-messaging-body"
							title={t("Minimize", "Perkecil")}
							aria-label={t("Minimize messaging", "Perkecil pesan")}>
							<ChevronDown size={18} />
						</button>
					</div>
				) : (
					<button
						className="messaging-launcher"
						onClick={() => setOpen(true)}
						aria-expanded={false}
						aria-controls="civilian-messaging-body"
						title={t("Messaging", "Pesan")}
						aria-label={
							unread > 0
								? t(
										`Messaging, ${unread} unread`,
										`Pesan, ${unread} belum dibaca`,
									)
								: t("Messaging", "Pesan")
						}>
						<MessageCircle size={24} aria-hidden="true" />
						{unread > 0 && (
							<span className="messaging-unread" aria-hidden="true">
								{unread}
							</span>
						)}
					</button>
				)}
				{open && (
					<div id="civilian-messaging-body" className="messaging-body">
						{error && (
							<div className="messaging-alert" role="alert">
								<p>{errorText}</p>
								<button
									onClick={() => setError("")}
									aria-label={t("Dismiss", "Tutup")}>
									<X size={14} />
								</button>
							</div>
						)}
						{secret && (
							<div className="messaging-secret">
								<strong>
									{t("Save your private link", "Simpan tautan rahasia")}
								</strong>
								<p>
									{t(
										"Use it to return on another device. Keep it private. Chat closes when your doctor marks the consultation complete. History is kept for 3 more days.",
										"Gunakan untuk kembali dari perangkat lain. Jangan dibagikan. Chat ditutup saat dokter menandai konsultasi selesai. Riwayat tersimpan selama 3 hari berikutnya.",
									)}
								</p>
								<div className="messaging-secret-row">
									<input
										ref={secretInput}
										aria-label={t("Private link", "Tautan rahasia")}
										readOnly
										value={secret}
										onFocus={(e) => e.target.select()}
									/>
									<button
										className="messaging-primary"
										onClick={() => void copySecret()}>
										{copied ? <Check size={15} /> : <Copy size={15} />}
										{copied ? t("Copied", "Tersalin") : t("Copy", "Salin")}
									</button>
								</div>
								<button
									className="messaging-link"
									onClick={() => {
										setSecret("");
										setCopied(false);
									}}>
									{t("I saved the link", "Sudah disimpan")}
								</button>
							</div>
						)}
						{selected ? (
							<div className="messaging-thread">
								<div className="messaging-thread-head">
									<button
										className="messaging-icon-button"
										onClick={() => {
											setSelected(null);
											void refresh();
										}}
										title={t("All consultations", "Semua konsultasi")}
										aria-label={t("All consultations", "Semua konsultasi")}>
										<ArrowLeft size={18} />
									</button>
									<div>
										<h3>{specialtyLabel(selected.specialty, language)}</h3>
										{doctorBadges(selected.doctors)}
										<small>
											<CalendarClock size={12} aria-hidden="true" />
											{schedule(selected.date, selected.time, language)}
										</small>
									</div>
									{selected.completedAt && (
										<span className="messaging-status">
											{t("Completed", "Selesai")}
										</span>
									)}
								</div>
								<ConsultationChat
									key={selected.id}
									id={selected.id}
									guest
									readOnly={!!selected.completedAt}
									language={language}
								/>
							</div>
						) : rows.length > 0 ? (
							<>
								<button className="messaging-new" onClick={() => setForm(true)}>
									<SquarePen size={15} aria-hidden="true" />
									{t("New consultation", "Konsultasi baru")}
								</button>
								<ul className="messaging-list">
									{rows.map((c) => (
										<li key={c.id}>
											<button disabled={busy} onClick={() => void choose(c)}>
												<span
													className="messaging-item-icon"
													aria-hidden="true">
													<Stethoscope size={16} />
												</span>
												<span className="messaging-item-text">
													<strong>
														{specialtyLabel(c.specialty, language)}
													</strong>
													{doctorBadges(c.doctors)}
													<small>{schedule(c.date, c.time, language)}</small>
												</span>
												<span className="messaging-item-meta">
													{pending(c) ? (
														<span
															className="unread-blink"
															role="status"
															aria-label={t(
																`${c.unread} new messages`,
																`${c.unread} pesan baru`,
															)}
														/>
													) : (
														c.completedAt && (
															<span className="messaging-status">
																{t("Completed", "Selesai")}
															</span>
														)
													)}
													<ChevronRight size={16} aria-hidden="true" />
												</span>
											</button>
										</li>
									))}
								</ul>
								<div className="messaging-footer">
									{confirmClear ? (
										<div className="messaging-confirm" role="group">
											<p>
												{t(
													"Remove access to these chats on this device? You will need your private link to open them again.",
													"Hapus akses chat di perangkat ini? Anda memerlukan tautan rahasia untuk membukanya lagi.",
												)}
											</p>
											<div>
												<button
													className="messaging-link"
													onClick={() => setConfirmClear(false)}>
													{t("Cancel", "Batal")}
												</button>
												<button
													className="messaging-danger"
													onClick={() => void clearAccess()}>
													{t("Clear access", "Hapus akses")}
												</button>
											</div>
										</div>
									) : (
										<button
											className="messaging-link"
											onClick={() => setConfirmClear(true)}>
											{t(
												"Clear access on this device",
												"Hapus akses di perangkat ini",
											)}
										</button>
									)}
								</div>
							</>
						) : (
							<div className="messaging-empty">
								<span className="messaging-avatar" aria-hidden="true">
									<MessageCircle size={22} />
								</span>
								<strong>
									{t("No consultations yet", "Belum ada konsultasi")}
								</strong>
								<p>
									{t(
										"Request a consultation to chat privately with a SAHD doctor. Already have one? Open your private link to see it here.",
										"Ajukan konsultasi untuk chat privat dengan dokter SAHD. Sudah pernah? Buka tautan rahasia Anda untuk melihatnya di sini.",
									)}
								</p>
								<button
									className="messaging-primary"
									onClick={() => setForm(true)}>
									<SquarePen size={16} aria-hidden="true" />
									{t("Request a consultation", "Ajukan konsultasi")}
								</button>
							</div>
						)}
					</div>
				)}
			</aside>
		</>
	);
}
