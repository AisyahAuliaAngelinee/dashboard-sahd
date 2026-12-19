"use client";
import { useEffect, useState } from "react";
import { AlertCircle, Check, SendHorizontal, ShieldCheck } from "lucide-react";
import { DateField, TimeField } from "@/components/portal/date-field";
import {
	consultationSpecialties,
	validateCivilianConsultation,
	specialtyLabel,
} from "@/lib/civilian-consultation";

const COMPLAINT_MAX = 5000;

/**
 * Civilian consultation request, styled like portal forms: numbered sections (as the portal's
 * report steps), specialty cards instead of a native select, and a footer that stays visible
 * while the fields scroll. Field names and validation are unchanged for the API.
 */
export default function CivilianConsultationForm({
	language = "en",
	onSuccess,
	onCancel,
}: {
	language?: "id" | "en";
	onSuccess: (token: string) => void;
	onCancel?: () => void;
}) {
	const t = (en: string, id: string) => (language === "id" ? id : en);
	const [available, setAvailable] = useState<string[]>([]),
		[loading, setLoading] = useState(true),
		[busy, setBusy] = useState(false),
		[message, setMessage] = useState(""),
		[specialty, setSpecialty] = useState(""),
		[date, setDate] = useState(""),
		[time, setTime] = useState(""),
		[complaint, setComplaint] = useState("");
	useEffect(() => {
		let active = true;
		fetch("/api/public/consultations")
			.then(async (r) => {
				const b = await r.json();
				if (!r.ok) throw Error();
				if (active) setAvailable(b.specialties);
			})
			.catch(() => {
				if (active) setMessage("unavailable");
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, []);
	async function submit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		if (busy) return;
		const input = Object.fromEntries(new FormData(e.currentTarget));
		const error = validateCivilianConsultation(input);
		if (error) {
			setMessage("invalid");
			return;
		}
		setBusy(true);
		setMessage("");
		try {
			const r = await fetch("/api/public/consultations", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(input),
			});
			const b = await r.json();
			if (!r.ok) {
				setMessage(r.status === 429 ? "rate" : "unavailable");
				return;
			}
			onSuccess(b.accessToken);
		} catch {
			setMessage("connection");
		} finally {
			setBusy(false);
		}
	}
	const required = (
		<span className="consult-required" aria-hidden="true">
			*
		</span>
	);
	return (
		<form className="consult-form" onSubmit={submit} aria-busy={busy}>
			<div className="consult-body">
				<section className="consult-section">
					<h3>
						<span className="consult-step">1</span>
						{t("Your details", "Data Anda")}
					</h3>
					<div className="consult-grid">
						<label className="consult-field">
							<span>
								{t("IC name", "Nama IC")}
								{required}
							</span>
							<input
								name="name"
								autoComplete="off"
								required
								maxLength={100}
								placeholder={t("Character name", "Nama karakter")}
							/>
						</label>
						<label className="consult-field">
							<span>
								{t("Discord username", "Username Discord")}
								{required}
							</span>
							<input
								name="discordUsername"
								autoComplete="off"
								autoCapitalize="none"
								spellCheck={false}
								pattern="(?!.*\.\.)[a-z0-9_.]{2,32}"
								required
								minLength={2}
								maxLength={32}
								placeholder="username"
							/>
							<small>
								{t(
									"Your unique username, not your display name.",
									"Username unik, bukan nama tampilan.",
								)}
							</small>
						</label>
					</div>
				</section>

				<section className="consult-section">
					<h3>
						<span className="consult-step">2</span>
						{t("Specialist", "Spesialis")}
						{required}
					</h3>
					<div
						className="consult-specialties"
						role="radiogroup"
						aria-label={t("Specialty", "Spesialis")}
						aria-busy={loading}>
						{consultationSpecialties.map((s) => {
							const open = available.includes(s);
							return (
								<label
									key={s}
									className="consult-specialty"
									data-checked={specialty === s}
									data-disabled={loading || !open}>
									<input
										type="radio"
										name="specialty"
										value={s}
										required
										disabled={loading || !open}
										checked={specialty === s}
										onChange={() => setSpecialty(s)}
									/>
									<span className="consult-specialty-name">
										{specialtyLabel(s, language)}
									</span>
									<span className="consult-specialty-status">
										{loading
											? t("Checking…", "Memeriksa…")
											: open
												? t("Available", "Tersedia")
												: t("Unavailable", "Belum tersedia")}
									</span>
									<span className="consult-specialty-check" aria-hidden="true">
										<Check size={12} strokeWidth={3} />
									</span>
								</label>
							);
						})}
					</div>
				</section>

				<section className="consult-section">
					<h3>
						<span className="consult-step">3</span>
						{t("Appointment", "Jadwal")}
						<small>WIB</small>
					</h3>
					<div className="consult-grid">
						<div className="consult-field consultation-date-field">
							<span>
								{t("Date", "Tanggal")}
								{required}
							</span>
							<DateField
								inline
								name="date"
								required
								label={t("Date (WIB)", "Tanggal (WIB)")}
								placeholder={t("Choose a date", "Pilih tanggal")}
								value={date}
								onChange={setDate}
								min={new Date().toLocaleDateString("en-CA", {
									timeZone: "Asia/Jakarta",
								})}
							/>
						</div>
						<div className="consult-field consultation-date-field">
							<span>
								{t("Time", "Jam")}
								{required}
							</span>
							<TimeField
								inline
								name="time"
								label={t("Time (WIB)", "Jam (WIB)")}
								value={time}
								onChange={setTime}
							/>
						</div>
					</div>
				</section>

				<section className="consult-section">
					<h3>
						<span className="consult-step">4</span>
						{t("Complaint", "Keluhan")}
						{required}
					</h3>
					<label className="consult-field">
						<span className="consult-sr">{t("Complaint", "Keluhan")}</span>
						<textarea
							name="complaint"
							rows={4}
							required
							maxLength={COMPLAINT_MAX}
							value={complaint}
							onChange={(e) => setComplaint(e.target.value)}
							placeholder={t(
								"Describe your symptoms and since when they started.",
								"Jelaskan gejala dan sejak kapan dirasakan.",
							)}
						/>
						<small className="consult-counter">
							{complaint.length.toLocaleString()} / {COMPLAINT_MAX.toLocaleString()}
						</small>
					</label>
				</section>

				<label className="consultation-trap" aria-hidden="true">
					Website
					<input name="website" tabIndex={-1} autoComplete="off" />
				</label>
				{message && (
					<p className="consult-alert" role="alert">
						<AlertCircle size={16} aria-hidden="true" />
						<span>
							{message === "invalid"
								? t(
										"Check all fields and choose a future appointment within one year (WIB).",
										"Periksa semua isian dan pilih jadwal mendatang maksimal satu tahun (WIB).",
									)
								: message === "rate"
									? t(
											"Too many requests. Try again in one hour.",
											"Terlalu banyak permintaan. Coba satu jam lagi.",
										)
									: t(
											"Consultation could not be submitted. Check your connection and specialty availability, then try again.",
											"Konsultasi belum dapat dikirim. Periksa koneksi dan ketersediaan spesialis, lalu coba kembali.",
										)}
						</span>
					</p>
				)}
			</div>
			<div className="consult-footer">
				<p>
					<ShieldCheck size={15} aria-hidden="true" />
					{t(
						"Only your care team can read this request.",
						"Hanya tim dokter Anda yang dapat membaca permintaan ini.",
					)}
				</p>
				<div>
					{onCancel && (
						<button type="button" className="consult-button-outline" onClick={onCancel}>
							{t("Cancel", "Batal")}
						</button>
					)}
					<button
						type="submit"
						className="consult-button-primary"
						disabled={busy || loading || !available.length}>
						{busy
							? t("Sending…", "Mengirim…")
							: t("Request consultation", "Ajukan konsultasi")}
						<SendHorizontal size={15} aria-hidden="true" />
					</button>
				</div>
			</div>
		</form>
	);
}
