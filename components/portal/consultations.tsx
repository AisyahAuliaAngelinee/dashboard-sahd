"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCheck,
  Search,
  MessageCircle,
  Clock,
} from "lucide-react";
import ConsultationChat from "./consultation-chat";
import { usePortal } from "./provider";
import { usePreferences } from "./preferences";
import { specialtyLabel } from "@/lib/civilian-consultation";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
type Request = {
  id: string;
  name: string;
  specialty: string;
  appointment_date: string;
  appointment_time: string;
  discord_id: string;
  discord_username: string | null;
  complaint: string;
  created_at: string;
  completed_at: string | null;
  history_delete_at: string | null;
  history_deleted_at: string | null;
};
export default function Consultations({ detailId }: { detailId?: string }) {
  const { mode, notices } = usePortal(),
    { language } = usePreferences(),
    t = (en: string, id: string) => (language === "id" ? id : en);
  const loaded = useRef(false);
  const [rows, setRows] = useState<Request[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [sort, setSort] = useState("newest"),
    [confirm, setConfirm] = useState(false),
    [completing, setCompleting] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(!loaded.current);
    if (mode === "demo") {
      setRows([]);
      setLoading(false);
      return;
    }
    fetch("/api/consultations", { headers: { "X-Sahd-Background": "1" } })
      .then(async (r) => {
        const b = await r.json();
        if (!r.ok) throw Error();
        if (active) {
          setRows(b.consultations);
          loaded.current = true;
          setError("");
        }
      })
      .catch(() => {
        if (active) setError("load");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, notices]);
  const detail = rows.find((r) => r.id === detailId);
  const shown = rows
    .filter(
      (r) =>
        (filter === "all" || (filter === "completed") === !!r.completed_at) &&
        `${r.name} ${r.specialty} ${r.complaint}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "newest"
        ? b.created_at.localeCompare(a.created_at)
        : a.created_at.localeCompare(b.created_at),
    );
  async function complete() {
    if (!detail || completing) return;
    setCompleting(true);
    try {
      const r = await fetch("/api/consultations/chat", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Sahd-Background": "1",
        },
        body: JSON.stringify({ id: detail.id, action: "complete" }),
      });
      const b = await r.json();
      if (!r.ok) throw Error();
      setRows((old) =>
        old.map((row) =>
          row.id === detail.id
            ? {
                ...row,
                completed_at: b.completedAt,
                history_delete_at: b.historyDeleteAt,
              }
            : row,
        ),
      );
      setConfirm(false);
      setError("");
    } catch {
      setError("complete");
    } finally {
      setCompleting(false);
    }
  }
  return (
    <div className="consultation-page consultation-workspace">
      <div className="consultation-heading">
        <div>
          <p className="label">SAHD · {t("CONSULTATIONS", "KONSULTASI")}</p>
          <h1>{t("Consultation room", "Ruang konsultasi")}</h1>
          <p className="muted">
            {t(
              "Your assigned consultations and private conversations.",
              "Konsultasi yang ditujukan kepada Anda dan percakapan privat.",
            )}
          </p>
        </div>
      </div>
      {error && (
        <p role="alert">
          {error === "complete"
            ? t(
                "Unable to complete. Please try again.",
                "Belum dapat menyelesaikan konsultasi. Silakan coba lagi.",
              )
            : t(
                "Unable to refresh. Existing conversations remain available.",
                "Pembaruan belum berhasil. Percakapan yang sudah dimuat tetap ditampilkan.",
              )}
        </p>
      )}
      <div className="consultation-inbox" data-detail={!!detailId}>
        <div className="consultation-inbox-toolbar">
          <select
            aria-label={t("Consultation status", "Status konsultasi")}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">
              {t("All consultations", "Semua konsultasi")}
            </option>
            <option value="open">{t("Open", "Berlangsung")}</option>
            <option value="completed">{t("Completed", "Selesai")}</option>
          </select>
          <select
            aria-label={t("Sort consultations", "Urutan konsultasi")}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="newest">{t("Newest", "Terbaru")}</option>
            <option value="oldest">{t("Oldest", "Terlama")}</option>
          </select>
        </div>
        <aside
          className="consultation-inbox-list"
          aria-label={t("Consultations", "Konsultasi")}
        >
          <label className="consultation-inbox-search">
            <Search size={17} />
            <input
              aria-label={t("Search consultations", "Cari konsultasi")}
              placeholder={t("Search consultations…", "Cari konsultasi…")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {loading ? (
            <p className="consultation-room-empty" role="status">
              {t("Loading…", "Memuat…")}
            </p>
          ) : shown.length ? (
            shown.map((row) => (
              <Link
                className="consultation-ticket"
                key={row.id}
                href={`/consultations/${row.id}`}
                aria-current={row.id === detailId ? "page" : undefined}
              >
                <span className="consultation-avatar" aria-hidden="true">
                  {row.name.trim().slice(0, 2).toUpperCase()}
                </span>
                <span className="consultation-ticket-text">
                  <strong>{row.name}</strong>
                  <span>{specialtyLabel(row.specialty, language)}</span>
                  <small className="consultation-complaint-preview">
                    {row.complaint}
                  </small>
                  <small>
                    {row.appointment_date} · {row.appointment_time.slice(0, 5)}{" "}
                    WIB
                  </small>
                </span>
                <span
                  className="consultation-state"
                  data-completed={!!row.completed_at}
                >
                  {row.completed_at
                    ? t("Completed", "Selesai")
                    : t("Open", "Berlangsung")}
                </span>
              </Link>
            ))
          ) : (
            <p className="consultation-room-empty">
              {t("No consultations found.", "Tidak ada konsultasi ditemukan.")}
            </p>
          )}
        </aside>
        <section
          className="consultation-room"
          aria-label={t("Selected consultation", "Konsultasi terpilih")}
        >
          {detail ? (
            <>
              <div className="consultation-room-heading">
                <Link className="consultation-back" href="/consultations">
                  <ArrowLeft size={18} />
                  {t("All consultations", "Semua konsultasi")}
                </Link>
                <div className="consultation-room-title">
                  <div>
                    <h2>{specialtyLabel(detail.specialty, language)}</h2>
                    <span
                      className="consultation-state"
                      data-completed={!!detail.completed_at}
                    >
                      {detail.completed_at
                        ? t("Completed", "Selesai")
                        : t("Open consultation", "Konsultasi berlangsung")}
                    </span>
                  </div>
                  <button
                    className="consultation-complete"
                    disabled={!!detail.completed_at || completing}
                    onClick={() => setConfirm(true)}
                  >
                    <CheckCheck size={18} />
                    {detail.completed_at
                      ? t("Completed", "Selesai")
                      : t("Mark as Complete", "Tandai selesai")}
                  </button>
                </div>
                <div className="consultation-person">
                  <span className="consultation-avatar" aria-hidden="true">
                    {detail.name.trim().slice(0, 2).toUpperCase()}
                  </span>
                  <div>
                    <strong>{detail.name}</strong>
                    <small>
                      Discord · {detail.discord_username || detail.discord_id}
                    </small>
                  </div>
                  <span className="consultation-schedule">
                    <Clock size={16} />
                    {detail.appointment_date} ·{" "}
                    {detail.appointment_time.slice(0, 5)} WIB
                  </span>
                </div>
              </div>
              <div className="consultation-request-summary">
                <h3>{t("Consultation request", "Permintaan konsultasi")}</h3>
                <p>{detail.complaint}</p>
              </div>
              <ConsultationChat
                key={detail.id}
                id={detail.id}
                readOnly={!!detail.completed_at}
                onRoomUpdate={(room) => {
                  if (room.completedAt && !detail.completed_at)
                    setRows((old) =>
                      old.map((row) =>
                        row.id === detail.id
                          ? {
                              ...row,
                              completed_at: room.completedAt,
                              history_delete_at: room.historyDeleteAt,
                            }
                          : row,
                      ),
                    );
                }}
              />
            </>
          ) : (
            <div className="consultation-room-empty">
              <MessageCircle size={36} />
              <h2>
                {detailId && !loading
                  ? t("Consultation unavailable", "Konsultasi tidak tersedia")
                  : t("Select a consultation", "Pilih konsultasi")}
              </h2>
              <p>
                {t(
                  "Choose a conversation from the list to view its details and messages.",
                  "Pilih percakapan dari daftar untuk melihat detail dan pesan.",
                )}
              </p>
            </div>
          )}
        </section>
      </div>
      <Dialog
        open={confirm}
        onOpenChange={(value) => {
          if (!completing) setConfirm(value);
        }}
      >
        <DialogContent className="consultation-completion-dialog">
          <DialogTitle>
            {t("Complete this consultation?", "Selesaikan konsultasi ini?")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Messaging will close for both you and the civilian. Chat history will be permanently deleted 3 days from completion.",
              "Pengiriman pesan akan ditutup untuk Anda dan civilian. Riwayat chat akan dihapus permanen 3 hari setelah selesai.",
            )}
          </DialogDescription>
          <div className="consultation-confirm-actions">
            <button disabled={completing} onClick={() => setConfirm(false)}>
              {t("Cancel", "Batal")}
            </button>
            <button
              className="consultation-complete"
              disabled={completing}
              onClick={() => void complete()}
            >
              {completing
                ? t("Completing…", "Menyelesaikan…")
                : t("Mark as Complete", "Tandai selesai")}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
