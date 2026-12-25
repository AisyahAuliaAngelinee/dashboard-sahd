"use client";
import { useEffect, useRef, useState } from "react";
import {GlidePill} from "@/components/portal/glide-pill";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCheck,
  Search,
  MessageCircle,
  Clock,
  Inbox,
  Stethoscope,
  CircleDot,
  CalendarDays,
  FileText,
  Trash2,
  Info,
} from "lucide-react";
import ConsultationChat from "./consultation-chat";
import { usePortal } from "./provider";
import { usePreferences } from "./preferences";
import { usePageFirstScroll } from "./use-page-first-scroll";
import { specialtyLabel } from "@/lib/civilian-consultation";
import {ChatSkeleton, ListSkeleton} from "@/components/portal/skeleton-handoff";
import {Skeleton} from "@/components/ui/skeleton";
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
export default function Consultations({ detailId: initialId }: { detailId?: string }) {
  const { mode, notices, appointments, markConsultationRead } = usePortal(),
    { language } = usePreferences(),
    t = (en: string, id: string) => (language === "id" ? id : en);
  const loaded = useRef(false);
  // Portal refreshes create new arrays every time; reload the inbox only when their content changed.
  const changes = [...notices, ...appointments]
    .map((item) => item.id + ("status" in item ? item.status : ""))
    .join();
  const inboxRef = useRef<HTMLDivElement>(null);
  usePageFirstScroll(inboxRef);
  const [rows, setRows] = useState<Request[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [specialty, setSpecialty] = useState(""),
    [sort, setSort] = useState("newest"),
    [confirm, setConfirm] = useState(false),
    [completing, setCompleting] = useState(false),
    [showDetails, setShowDetails] = useState(false),
    [detailId, setDetailId] = useState<string | undefined>(initialId);
  // Choosing a conversation only swaps the room and updates the URL; the page itself is not re-rendered.
  useEffect(() => {
    const sync = () => {
      const match = window.location.pathname.match(/^\/consultations\/([^/]+)\/?$/);
      setDetailId(match ? decodeURIComponent(match[1]) : undefined);
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  // Phones: the inbox is exactly as tall as the screen under the topbar. The page scrolls until the
  // inbox meets the topbar ("docked"); only then does the conversation list scroll on its own, so a
  // swipe over the list first moves the page title away instead of the list.
  useEffect(() => {
    const el = inboxRef.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const limit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--topbar-bottom")) || 0;
      el.dataset.docked = String(el.getBoundingClientRect().top - limit <= 1);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  // Phones: an opened conversation fills the screen under the topbar, so the composer stays in view.
  useEffect(() => {
    setShowDetails(false);
    const el = inboxRef.current;
    if (!detailId || !el || !window.matchMedia("(max-width: 760px)").matches) return;
    const limit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--topbar-bottom")) || 0;
    const gap = el.getBoundingClientRect().top - limit;
    if (gap > 1) window.scrollTo({ top: window.scrollY + gap, behavior: "instant" });
  }, [detailId]);
  const open = (event: React.MouseEvent<HTMLAnchorElement>, id?: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (id === detailId) return;
    setDetailId(id);
    window.history.pushState(null, "", id ? `/consultations/${encodeURIComponent(id)}` : "/consultations");
  };
  useEffect(() => {
    let active = true;
    setLoading(!loaded.current);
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
  }, [mode, changes]);
  // Conversations with an update the doctor has not opened yet (their message notifications are unread).
  const unreadIds = new Set(
    notices
      .filter((n) => !n.read && n.href.startsWith("/consultations/"))
      .map((n) => n.href.slice("/consultations/".length)),
  );
  const openedUnread = !!detailId && unreadIds.has(detailId);
  useEffect(() => {
    if (detailId && openedUnread) markConsultationRead(detailId);
  }, [detailId, openedUnread, markConsultationRead]);
  const detail = rows.find((r) => r.id === detailId);
  const shown = rows
    .filter(
      (r) =>
        (filter === "all" || (filter === "completed") === !!r.completed_at) &&
        (!specialty || r.specialty === specialty) &&
        `${r.name} ${r.specialty} ${r.complaint}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "newest"
        ? b.created_at.localeCompare(a.created_at)
        : a.created_at.localeCompare(b.created_at),
    );
  const specialties = Object.entries(
    rows.reduce<Record<string, number>>((counts, row) => {
      counts[row.specialty] = (counts[row.specialty] || 0) + 1;
      return counts;
    }, {}),
  ).sort(([a], [b]) => a.localeCompare(b));
  const initials = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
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
  const detailsBody = detail && (
    <>
      <div className="consultation-details-person">
        <span className="consultation-avatar" aria-hidden="true">
          {initials(detail.name)}
        </span>
        <div>
          <strong>{detail.name}</strong>
          <small>
            Discord · {detail.discord_username || detail.discord_id}
          </small>
        </div>
      </div>
      <dl className="consultation-details-stats">
        <div>
          <dt>
            <CircleDot size={15} />
            Status
          </dt>
          <dd data-completed={!!detail.completed_at}>
            {detail.completed_at
              ? t("Completed", "Selesai")
              : t("Active", "Aktif")}
          </dd>
        </div>
        <div>
          <dt>
            <CalendarDays size={15} />
            {t("Schedule", "Jadwal")}
          </dt>
          <dd>
            {detail.appointment_date} · {detail.appointment_time.slice(0, 5)} WIB
          </dd>
        </div>
        <div>
          <dt>
            <Stethoscope size={15} />
            {t("Requested specialist", "Spesialis yang dituju")}
          </dt>
          <dd>{specialtyLabel(detail.specialty, language)}</dd>
        </div>
        <div>
          <dt>
            <Clock size={15} />
            {t("Requested", "Diajukan")}
          </dt>
          <dd>
            {new Date(detail.created_at).toLocaleString(
              language === "id" ? "id-ID" : "en-GB",
              { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" },
            )}
          </dd>
        </div>
      </dl>
      <div className="consultation-details-section">
        <h3>
          <FileText size={15} />
          {t("Consultation request", "Permintaan konsultasi")}
        </h3>
        <p>{detail.complaint}</p>
      </div>
      {detail.history_delete_at && (
        <div className="consultation-details-section">
          <h3>
            <Trash2 size={15} />
            {t("History deletion", "Penghapusan riwayat")}
          </h3>
          <p>
            {new Date(detail.history_delete_at).toLocaleString(
              language === "id" ? "id-ID" : "en-GB",
              { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" },
            )}{" "}
            WIB
          </p>
        </div>
      )}
    </>
  );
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
      <div ref={inboxRef} className="consultation-inbox" data-detail={!!detailId}>
        <nav
          className="consultation-folders"
          aria-label={t("Consultation filters", "Filter konsultasi")}
        >
          <div className="consultation-folders-title">
            <Inbox size={18} />
            <strong>Inbox</strong>
          </div>
          <p className="consultation-folders-label">
            {t("Conversations", "Percakapan")}
          </p>
          {(
            [
              ["all", t("All", "Semua"), rows.length, MessageCircle],
              ["open", t("Open", "Berlangsung"), rows.filter((r) => !r.completed_at).length, Clock],
              ["completed", t("Completed", "Selesai"), rows.filter((r) => r.completed_at).length, CheckCheck],
            ] as const
          ).map(([value, label, count, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value && !specialty}
              onClick={() => {
                setFilter(value);
                setSpecialty("");
              }}
            >
              <GlidePill active={filter === value && !specialty} layoutId="glide-folder" />
              <Icon size={16} />
              <span>{label}</span>
              <small>{count}</small>
            </button>
          ))}
          {specialties.length > 0 && (
            <>
              <p className="consultation-folders-label">
                {t("Specialties", "Spesialisasi")}
              </p>
              {specialties.map(([value, count]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={specialty === value}
                  onClick={() => {
                    setSpecialty(specialty === value ? "" : value);
                    setFilter("all");
                  }}
                >
                  <GlidePill active={specialty === value} layoutId="glide-folder" />
                  <Stethoscope size={16} />
                  <span>{specialtyLabel(value, language)}</span>
                  <small>{count}</small>
                </button>
              ))}
            </>
          )}
        </nav>
        <aside
          className="consultation-inbox-list"
          aria-label={t("Consultations", "Konsultasi")}
        >
          <div className="consultation-list-sticky">
          <div className="consultation-list-head">
            <h2>
              {specialty
                ? specialtyLabel(specialty, language)
                : filter === "open"
                  ? t("Open", "Berlangsung")
                  : filter === "completed"
                    ? t("Completed", "Selesai")
                    : t("All", "Semua")}
            </h2>
            <select
              className="consultation-filter-select"
              aria-label={t("Consultation status", "Status konsultasi")}
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setSpecialty("");
              }}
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
          <label className="consultation-inbox-search">
            <Search size={17} />
            <input
              aria-label={t("Search consultations", "Cari konsultasi")}
              placeholder={t("Search chats and patients…", "Cari chat dan pasien…")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          </div>
          <div className="consultation-ticket-list">
          {loading ? (
            <ListSkeleton rows={6} />
          ) : shown.length ? (
            shown.map((row) => (
              <Link
                className="consultation-ticket"
                key={row.id}
                href={`/consultations/${row.id}`}
                onClick={(event) => open(event, row.id)}
                aria-current={row.id === detailId ? "page" : undefined}
              >
                <span
                  className="consultation-avatar"
                  data-online={!row.completed_at}
                  aria-hidden="true"
                >
                  {initials(row.name)}
                </span>
                <span className="consultation-ticket-text">
                  <span className="consultation-ticket-top">
                    <strong>{row.name}</strong>
                    {!row.completed_at && row.id !== detailId && unreadIds.has(row.id) && (
                      <span
                        className="unread-blink"
                        role="status"
                        aria-label={t("New messages", "Pesan baru")}
                      />
                    )}
                    <time>{row.appointment_time.slice(0, 5)}</time>
                  </span>
                  <span className="consultation-ticket-bottom">
                    <small className="consultation-complaint-preview">
                      {row.complaint}
                    </small>
                    <span
                      className="consultation-state"
                      data-completed={!!row.completed_at}
                    >
                      {row.completed_at
                        ? t("Completed", "Selesai")
                        : t("Open", "Berlangsung")}
                    </span>
                  </span>
                  <small className="consultation-ticket-meta">
                    {specialtyLabel(row.specialty, language)} · {row.appointment_date}
                  </small>
                </span>
              </Link>
            ))
          ) : (
            <p className="consultation-room-empty">
              {t("No consultations found.", "Tidak ada konsultasi ditemukan.")}
            </p>
          )}
          </div>
        </aside>
        <section
          className="consultation-room"
          aria-label={t("Selected consultation", "Konsultasi terpilih")}
        >
          {detail ? (
            <>
              <div className="consultation-room-bar">
                <Link className="consultation-back" href="/consultations" onClick={(event) => open(event)}>
                  <ArrowLeft size={18} />
                  <span>{t("All consultations", "Semua konsultasi")}</span>
                </Link>
                <div className="consultation-room-bar-title">
                  <MessageCircle size={18} />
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
                  type="button"
                  className="consultation-details-toggle"
                  aria-label={t("Patient details", "Detail pasien")}
                  title={t("Patient details", "Detail pasien")}
                  onClick={() => setShowDetails(true)}
                >
                  <Info size={17} />
                </button>
                <button
                  className="consultation-complete"
                  disabled={!!detail.completed_at || completing}
                  onClick={() => setConfirm(true)}
                  aria-label={detail.completed_at ? t("Completed", "Selesai") : t("Mark as Complete", "Tandai selesai")}
                  title={detail.completed_at ? t("Completed", "Selesai") : t("Mark as Complete", "Tandai selesai")}
                >
                  <CheckCheck size={17} />
                  <span className="consultation-complete-label">
                    {detail.completed_at
                      ? t("Completed", "Selesai")
                      : t("Mark as Complete", "Tandai selesai")}
                  </span>
                </button>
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
          ) : loading && detailId ? (
            <div className="consultation-room-loading" aria-busy="true" aria-label={t("Loading consultation", "Memuat konsultasi")}>
              <div className="consultation-room-bar">
                <Skeleton className="h-5 w-5 rounded-full" />
                <Skeleton className="h-4 w-40" />
              </div>
              <ChatSkeleton />
            </div>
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
        {detail && (
          <aside
            className="consultation-details"
            aria-label={t("Patient details", "Detail pasien")}
          >
            {detailsBody}
          </aside>
        )}
      </div>
      <Dialog open={showDetails && !!detail} onOpenChange={setShowDetails}>
        <DialogContent className="portal consultation-details-dialog">
          <DialogTitle>{t("Patient details", "Detail pasien")}</DialogTitle>
          <DialogDescription className="sr-only">
            {t("Patient and consultation information.", "Informasi pasien dan konsultasi.")}
          </DialogDescription>
          <div className="consultation-workspace consultation-details">{detailsBody}</div>
        </DialogContent>
      </Dialog>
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
