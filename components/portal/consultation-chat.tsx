"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  createClient,
  type RealtimeChannel,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { useOptionalPreferences } from "./preferences";
import { SendHorizontal } from "lucide-react";
import {ChatSkeleton} from "@/components/portal/skeleton-handoff";
type Message = {
  id: string;
  body: string;
  sender: string;
  senderName?: string;
  createdAt: string;
};
const backgroundHeaders = { "X-Sahd-Background": "1" };
export default function ConsultationChat({
  id,
  guest = false,
  language: providedLanguage,
  readOnly = false,
  onRoomUpdate,
}: {
  id?: string;
  guest?: boolean;
  language?: "id" | "en";
  readOnly?: boolean;
  onRoomUpdate?: (room: {
    completedAt: string | null;
    historyDeleteAt: string | null;
  }) => void;
}) {
  const preferences = useOptionalPreferences(),
    language = providedLanguage || preferences?.language || "en";
  const t = (en: string, id: string) => (language === "id" ? id : en);
  const endpoint = guest
    ? "/api/public/consultation-chat"
    : "/api/consultations/chat";
  const [messages, setMessages] = useState<Message[]>([]),
    [body, setBody] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [connected, setConnected] = useState(false),
    [hasNew, setHasNew] = useState(false),
    [peerTyping, setPeerTyping] = useState(false);
  // Typing signals travel on the chat's realtime topic as broadcasts: nothing is stored.
  const me = guest ? "civilian" : "doctor";
  const channelRef = useRef<RealtimeChannel | undefined>(undefined),
    typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    lastTypingSent = useRef(0);
  const list = useRef<HTMLDivElement>(null),
    follow = useRef(true),
    forceScroll = useRef(false),
    refreshRef = useRef<() => Promise<void>>(async () => {});
  const [closed, setClosed] = useState(false),
    [historyDeleteAt, setHistoryDeleteAt] = useState<string | null>(null),
    [historyPurged, setHistoryPurged] = useState(false);
  const roomCallback = useRef(onRoomUpdate);
  roomCallback.current = onRoomUpdate;
  const cannotSend = readOnly || closed;
  const lastId = messages.at(-1)?.id;
  function scrollToLatest() {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
    follow.current = true;
    setHasNew(false);
  }
  // Keep the typing indicator in view when the reader is following the latest messages.
  useLayoutEffect(() => {
    const el = list.current;
    if (peerTyping && el && follow.current) el.scrollTop = el.scrollHeight;
  }, [peerTyping]);
  useEffect(() => () => clearTimeout(typingTimer.current), []);
  function signalTyping(value: string) {
    const now = Date.now();
    if (cannotSend || !value.trim() || now - lastTypingSent.current < 2500) return;
    lastTypingSent.current = now;
    void channelRef.current
      ?.send({ type: "broadcast", event: "typing", payload: { from: me } })
      .catch(() => undefined);
  }
  useLayoutEffect(() => {
    if (follow.current || forceScroll.current) {
      scrollToLatest();
      forceScroll.current = false;
    } else setHasNew(true);
  }, [lastId]);
  useEffect(() => {
    let active = true,
      running = false,
      queued = false,
      lastRead = "",
      topic = "",
      channel: RealtimeChannel | undefined,
      client: SupabaseClient | undefined,
      debounce: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    function subscribe(nextTopic: string) {
      if (nextTopic === topic || !/^consultation:[a-f0-9]{64}$/.test(nextTopic))
        return;
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
        key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!url || !key) return;
      if (channel && client) void client.removeChannel(channel);
      topic = nextTopic;
      // Separate client: never overwrite or consume the doctor's auth session.
      client ??= createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      channel = client
        .channel(topic)
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          if (!active || payload?.from === me) return;
          setPeerTyping(true);
          clearTimeout(typingTimer.current);
          typingTimer.current = setTimeout(() => setPeerTyping(false), 4000);
        })
        .on("broadcast", { event: "messages-changed" }, () => {
          clearTimeout(typingTimer.current);
          setPeerTyping(false);
          clearTimeout(debounce);
          debounce = setTimeout(() => void refresh(), 100);
        })
        .subscribe((status) => {
          if (!active) return;
          channelRef.current = status === "SUBSCRIBED" ? channel : undefined;
          setConnected(status === "SUBSCRIBED");
          if (status === "SUBSCRIBED") void refresh();
        });
    }
    async function refresh() {
      if (!active) return;
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        const r = await fetch(
          endpoint + (id ? `?id=${encodeURIComponent(id)}` : ""),
          {
            cache: "no-store",
            headers: backgroundHeaders,
            signal: controller.signal,
          },
        );
        const data = await r.json();
        if (!r.ok) {
          if (active && [401, 403, 404, 409].includes(r.status)) {
            setMessages([]);
            if (channel && client) {
              void client.removeChannel(channel);
              channel = undefined;
              channelRef.current = undefined;
              topic = "";
              setConnected(false);
            }
          }
          throw Error("unavailable");
        }
        if (!active) return;
        setClosed(data.status === "completed");
        setHistoryDeleteAt(data.historyDeleteAt || null);
        setHistoryPurged(!!data.historyPurged);
        roomCallback.current?.({
          completedAt: data.completedAt || null,
          historyDeleteAt: data.historyDeleteAt || null,
        });
        setMessages((previous) =>
          previous.length === data.messages.length &&
          previous.every((m, i) => m.id === data.messages[i].id)
            ? previous
            : data.messages,
        );
        setError("");
        if (data.realtimeTopic) subscribe(data.realtimeTopic);
        const latest = data.messages.at(-1)?.createdAt;
        if (
          guest &&
          document.visibilityState === "visible" &&
          follow.current &&
          latest &&
          latest !== lastRead
        ) {
          const read = await fetch(endpoint, {
            method: "POST",
            headers: {
              ...backgroundHeaders,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ action: "read", id, seenAt: latest }),
            signal: controller.signal,
          });
          if (read.ok) lastRead = latest;
        }
      } catch {
        if (active) setError("unavailable");
      } finally {
        running = false;
        if (active) {
          setLoading(false);
          if (queued) {
            queued = false;
            void refresh();
          }
        }
      }
    }
    refreshRef.current = refresh;
    void refresh();
    // Recover missed events, interrupted sockets, expiry, and changes made outside the app.
    // While the live channel is connected this is only a safety net, so it runs once a minute.
    let tick = 0;
    const timer = setInterval(() => {
      tick++;
      const due = !channelRef.current || tick % 4 === 0;
      if (due && document.visibilityState === "visible") void refresh();
    }, 15000);
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", visible);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      clearTimeout(debounce);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", visible);
      if (client) void client.removeAllChannels();
    };
  }, [endpoint, id, guest]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy || cannotSend || !body.trim()) return;
    setBusy(true);
    const sent = body;
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { ...backgroundHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ id, body: sent }),
      });
      if (!r.ok) throw Error();
      setBody((current) => (current === sent ? "" : current));
      lastTypingSent.current = 0;
      forceScroll.current = true;
      follow.current = true;
      scrollToLatest();
      setError("");
      await refreshRef.current();
    } catch {
      setError("unavailable");
      await refreshRef.current();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="consultation-chat">
      <h2>{t("Consultation chat", "Chat konsultasi")}</h2>
      <p>
        {t(
          "Private consultation with your care team.",
          "Konsultasi privat dengan tim dokter.",
        )}
      </p>
      <small className="consultation-connection" role="status">
        {connected
          ? t("Live", "Terhubung langsung")
          : t("Syncing in the background", "Sinkronisasi di latar belakang")}
      </small>
      <div
        ref={list}
        className="consultation-messages"
        role="log"
        aria-live="polite"
        aria-label={t("Consultation messages", "Pesan konsultasi")}
        onScroll={() => {
          const el = list.current;
          if (!el) return;
          follow.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          if (follow.current) setHasNew(false);
        }}
      >
        {loading && !messages.length ? (
          <ChatSkeleton />
        ) : (
          !messages.length && <p>{t("No messages yet.", "Belum ada pesan.")}</p>
        )}
        {messages.map((m) => (
          <article
            key={m.id}
            data-own={m.sender === (guest ? "civilian" : "doctor")}
          >
            <small>
              {m.senderName ||
                (m.sender === "doctor"
                  ? t("Doctor", "Dokter")
                  : "Civilian")}{" "}
              ·{" "}
              {new Date(m.createdAt).toLocaleString(
                language === "id" ? "id-ID" : "en-GB",
                { timeZone: "Asia/Jakarta" },
              )}{" "}
              WIB
            </small>
            <p>{m.body}</p>
          </article>
        ))}
        {peerTyping && (
          <div className="consultation-typing" aria-live="off">
            <span className="consultation-typing-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>
              {guest
                ? t("Doctor is typing…", "Dokter sedang mengetik…")
                : t("Patient is typing…", "Pasien sedang mengetik…")}
            </span>
          </div>
        )}
      </div>
      {hasNew && (
        <button
          type="button"
          className="consultation-new-messages"
          onClick={scrollToLatest}
        >
          {t("New messages ↓", "Pesan terbaru ↓")}
        </button>
      )}
      {error && (
        <p role="alert">
          {t(
            "Unable to update chat. Retrying in the background; your draft is kept. Access may have expired.",
            "Chat belum dapat diperbarui. Mencoba lagi di latar belakang; draft tetap tersimpan. Akses mungkin sudah berakhir.",
          )}
        </p>
      )}
      {cannotSend ? (
        <div className="consultation-closed" role="status">
          <strong>{t("Consultation completed", "Konsultasi selesai")}</strong>
          <p>
            {historyPurged
              ? t(
                  "Chat history has been deleted.",
                  "Riwayat chat telah dihapus.",
                )
              : t(
                  "Messaging is closed for both parties. History is available for 3 days after completion.",
                  "Pengiriman pesan ditutup untuk kedua pihak. Riwayat tersedia selama 3 hari setelah konsultasi selesai.",
                )}
          </p>
          {!historyPurged && historyDeleteAt && (
            <small>
              {t("History deletion: ", "Penghapusan riwayat: ")}
              {new Date(historyDeleteAt).toLocaleString(
                language === "id" ? "id-ID" : "en-GB",
                { timeZone: "Asia/Jakarta" },
              )}{" "}
              WIB
            </small>
          )}
        </div>
      ) : (
        <form onSubmit={send}>
          <label>
            {t("Message", "Pesan")}
            <textarea
              aria-label={t("Message", "Pesan")}
              placeholder={t("Type a message…", "Tulis pesan…")}
              required
              maxLength={2000}
              rows={3}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                signalTyping(e.target.value);
              }}
            />
          </label>
          <button
            className="consultation-send"
            disabled={busy || !body.trim()}
            title={t("Send message", "Kirim pesan")}
          >
            <SendHorizontal size={16} aria-hidden="true" />
            <span className="consultation-send-label">
              {busy
                ? t("Sending…", "Mengirim…")
                : t("Send message", "Kirim pesan")}
            </span>
          </button>
        </form>
      )}
    </section>
  );
}
