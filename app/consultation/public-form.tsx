"use client";
import { useEffect, useState } from "react";
import { DateField, TimeField } from "@/components/portal/date-field";
import {
  consultationSpecialties,
  validateCivilianConsultation,
  specialtyLabel,
} from "@/lib/civilian-consultation";
export default function CivilianConsultationForm({
  language = "en",
  onSuccess,
}: {
  language?: "id" | "en";
  onSuccess: (token: string) => void;
}) {
  const t = (en: string, id: string) => (language === "id" ? id : en);
  const [available, setAvailable] = useState<string[]>([]),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [date, setDate] = useState(""),
    [time, setTime] = useState("");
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
  return (
    <form onSubmit={submit} aria-busy={busy}>
      <label>
        {t("IC name", "Nama IC")}
        <input name="name" autoComplete="off" required maxLength={100} />
      </label>
      <label>
        {t("Specialty", "Spesialis")}
        <select name="specialty" required disabled={loading} defaultValue="">
          <option value="" disabled>
            {loading
              ? t("Loading…", "Memuat…")
              : t("Choose a specialty", "Pilih spesialis")}
          </option>
          {consultationSpecialties.map((s) => (
            <option key={s} value={s} disabled={!available.includes(s)}>
              {specialtyLabel(s, language)}
              {!available.includes(s)
                ? t(" — unavailable", " — belum tersedia")
                : ""}
            </option>
          ))}
        </select>
      </label>
      <div className="consultation-date-field">
        <span>{t("Date (WIB)", "Tanggal (WIB)")}</span>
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
      <div className="consultation-date-field">
        <span>{t("Time (WIB)", "Jam (WIB)")}</span>
        <TimeField inline name="time" label={t("Time (WIB)", "Jam (WIB)")} value={time} onChange={setTime} />
      </div>
      <label className="consultation-wide">
        {t("Discord username", "Username Discord")}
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
            "Use your unique username, not your display name.",
            "Gunakan username unik, bukan nama tampilan.",
          )}
        </small>
      </label>
      <label className="consultation-wide">
        {t("Complaint", "Keluhan")}
        <textarea name="complaint" rows={4} required maxLength={5000} />
      </label>
      <label className="consultation-trap" aria-hidden="true">
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      {message && (
        <p className="consultation-feedback" role="alert">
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
        </p>
      )}
      <button type="submit" disabled={busy || loading || !available.length}>
        {busy
          ? t("Sending…", "Mengirim…")
          : t("Request consultation", "Ajukan konsultasi")}
      </button>
    </form>
  );
}
