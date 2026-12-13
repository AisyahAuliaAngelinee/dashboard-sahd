"use client";
import { useEffect, useState } from "react";
import {
  ChevronUp,
  ChevronDown,
  MessageCircle,
  Plus,
  ArrowLeft,
  Languages,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import CivilianConsultationForm from "./public-form";
import ConsultationChat from "@/components/portal/consultation-chat";
import { specialtyLabel } from "@/lib/civilian-consultation";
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
export default function PublicConsultationHub() {
  const [language, setLanguage] = useState<"en" | "id">("en"),
    [form, setForm] = useState(false),
    [open, setOpen] = useState(false),
    [rows, setRows] = useState<Conversation[]>([]),
    [selected, setSelected] = useState<Conversation | null>(null),
    [secret, setSecret] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const t = (en: string, id: string) => (language === "id" ? id : en);
  async function refresh() {
    try {
      const r = await fetch("/api/public/consultation-chat?view=inbox", {
        cache: "no-store",
        headers: { "X-Sahd-Background": "1" },
      });
      if (r.ok) {
        const b = await r.json();
        setRows(b.conversations);
        setSelected((old) =>
          old
            ? b.conversations.find((c: Conversation) => c.id === old.id) || null
            : null,
        );
      }
    } catch {}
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
    const show = () => setForm(true);
    window.addEventListener("sahd-open-consultation", show);
    let active = true;
    async function start() {
      const token = new URLSearchParams(location.hash.slice(1)).get("access");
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
        } catch {
          if (active) setError("restore");
        }
      } else if (location.pathname === "/consultation") setForm(true);
      else if (location.pathname === "/consultation/dashboard") setOpen(true);
      await refresh();
    }
    void start();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 10000);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("sahd-open-consultation", show);
      window.removeEventListener("storage", sync);
    };
  }, []);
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
      setError("");
    } catch {
      setError("restore");
    } finally {
      setBusy(false);
    }
  }
  async function clearAccess() {
    try {
      const r = await fetch("/api/public/consultation-chat", {
        method: "DELETE",
      });
      if (r.ok) {
        setRows([]);
        setSelected(null);
        setSecret("");
      }
    } catch {
      setError("restore");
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
  return (
    <>
      <Dialog open={form} onOpenChange={setForm}>
        <DialogContent
          showCloseButton={false}
          className="civilian-form-dialog public-consultation"
        >
          <DialogClose aria-label={t("Close", "Tutup")}>
            <X size={20} />
          </DialogClose>
          <DialogTitle>
            {t("Request a consultation", "Ajukan konsultasi")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Choose your specialist and preferred appointment. Your care team will confirm the schedule in private chat. All times are in WIB.",
              "Pilih spesialis dan jadwal konsultasi. Tim dokter akan mengonfirmasi jadwal melalui chat privat. Semua waktu menggunakan WIB.",
            )}
          </DialogDescription>
          <button
            className="civilian-language"
            type="button"
            onClick={toggleLanguage}
          >
            <Languages size={16} />
            {language === "en" ? "Bahasa Indonesia" : "English"}
          </button>
          <CivilianConsultationForm
            language={language}
            onSuccess={(token) => {
              setForm(false);
              setOpen(true);
              setSelected(null);
              setSecret(
                location.origin + "/consultation/dashboard#access=" + token,
              );
              void refresh();
            }}
          />
        </DialogContent>
      </Dialog>
      <aside
        className="civilian-messaging"
        aria-label={t("Consultation messaging", "Pesan konsultasi")}
      >
        <div className="messaging-heading">
          <button onClick={() => setOpen(!open)} aria-expanded={open}>
            <MessageCircle size={20} />
            {t("Messaging", "Pesan")}
            {rows.some((c) => c.unread > 0) && (
              <span className="messaging-unread">
                {rows.reduce((n, c) => n + c.unread, 0)}
              </span>
            )}
            {open ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          </button>
          <button
            onClick={() => setForm(true)}
            aria-label={t("New consultation", "Konsultasi baru")}
          >
            <Plus size={20} />
          </button>
        </div>
        {open && (
          <div className="messaging-body">
            <button className="messaging-language" onClick={toggleLanguage}>
              <Languages size={16} />
              {language === "en" ? "Bahasa Indonesia" : "English"}
            </button>
            {error && (
              <p role="alert">
                {t(
                  "This private link is invalid or the chat history has expired.",
                  "Tautan rahasia tidak valid atau masa penyimpanan chat telah berakhir.",
                )}
              </p>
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
                <input
                  aria-label={t("Private link", "Tautan rahasia")}
                  readOnly
                  value={secret}
                  onFocus={(e) => e.target.select()}
                />
                <button onClick={() => setSecret("")}>
                  {t("I saved the link", "Sudah disimpan")}
                </button>
              </div>
            )}
            {selected ? (
              <>
                <button onClick={() => setSelected(null)}>
                  <ArrowLeft size={16} />
                  {t("All consultations", "Semua konsultasi")}
                </button>
                <h3>{specialtyLabel(selected.specialty, language)}</h3>
                <p>{selected.doctors.join(", ")}</p>
                <small>
                  {selected.date} · {selected.time.slice(0, 5)} WIB
                </small>
                <ConsultationChat
                  key={selected.id}
                  id={selected.id}
                  guest
                  readOnly={!!selected.completedAt}
                  language={language}
                />
              </>
            ) : (
              <div className="messaging-list">
                {rows.length > 0 && (
                  <button onClick={() => void clearAccess()}>
                    {t(
                      "Clear access on this device",
                      "Hapus akses di perangkat ini",
                    )}
                  </button>
                )}
                {!rows.length && (
                  <p>
                    {t(
                      "No available consultations. Start a consultation or open your private link to see your chat history.",
                      "Belum ada konsultasi yang tersedia. Ajukan konsultasi atau buka tautan rahasia untuk melihat riwayat chat.",
                    )}
                  </p>
                )}
                {rows.map((c) => (
                  <button
                    key={c.id}
                    disabled={busy}
                    onClick={() => void choose(c)}
                  >
                    <strong>{specialtyLabel(c.specialty, language)}</strong>
                    {c.completedAt && (
                      <small>
                        {t("Completed · read only", "Selesai · hanya baca")}
                      </small>
                    )}
                    <span>{c.doctors.join(", ")}</span>
                    <small>
                      {c.date} · {c.time.slice(0, 5)} WIB
                      {c.unread > 0 ? ` · ${c.unread} ${t("new", "baru")}` : ""}
                    </small>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
