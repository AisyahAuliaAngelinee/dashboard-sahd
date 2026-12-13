"use client";
import { useEffect, useState } from "react";
import { useOptionalPreferences } from "./preferences";
type Message = {
  id: string;
  body: string;
  sender: string;
  senderName?: string;
  createdAt: string;
};
export default function ConsultationChat({
  id,
  guest = false,
  language: providedLanguage,
}: {
  id?: string;
  guest?: boolean;
  language?: "id" | "en";
}) {
  const preferences = useOptionalPreferences();
  const language = providedLanguage || preferences?.language || "en";
  const t = (en: string, id: string) => (language === "id" ? id : en);
  const endpoint = guest
    ? "/api/public/consultation-chat"
    : "/api/consultations/chat";
  const [messages, setMessages] = useState<Message[]>([]),
    [body, setBody] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const r = await fetch(
          endpoint + (id ? `?id=${encodeURIComponent(id)}` : ""),
          { cache: "no-store" },
        );
        const b = await r.json();
        if (!r.ok) throw Error("unavailable");
        if (active) {
          setMessages(b.messages);
          setError("");
          if (
            guest &&
            document.visibilityState === "visible" &&
            b.messages.length
          )
            await fetch(endpoint, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "read",
                id,
                seenAt: b.messages.at(-1).createdAt,
              }),
            });
        }
      } catch (e) {
        if (active)
          setError(e instanceof Error ? e.message : "Chat gagal dimuat.");
      }
    }
    void refresh();
    const timer = setInterval(refresh, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [endpoint, guest, id]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !body.trim()) return;
    setBusy(true);
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, body }),
      });
      const b = await r.json();
      if (!r.ok) throw Error("unavailable");
      setBody("");
      const response = await fetch(
        endpoint + (id ? `?id=${encodeURIComponent(id)}` : ""),
        { cache: "no-store" },
      );
      if (response.ok) setMessages((await response.json()).messages);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pesan gagal dikirim.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="consultation-chat">
      <h2>{t("Consultation chat", "Chat konsultasi")}</h2>
      <p>
        {t(
          "Private messages. Access ends at the scheduled appointment.",
          "Pesan privat. Akses berakhir saat jadwal konsultasi.",
        )}
      </p>
      <div
        className="consultation-messages"
        role="log"
        aria-label={t("Consultation messages", "Pesan konsultasi")}
      >
        {!messages.length && <p>{t("No messages yet.", "Belum ada pesan.")}</p>}
        {messages.map((m) => (
          <article
            key={m.id}
            data-own={m.sender === (guest ? "civilian" : "doctor")}
          >
            <small>
              {m.senderName ||
                (m.sender === "doctor"
                  ? t("Doctor", "Dokter")
                  : t("Civilian", "Civilian"))}{" "}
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
      </div>
      {error && (
        <p role="alert">
          {t(
            "Chat is unavailable. Your session may have expired; reopen your private link or try again.",
            "Chat tidak tersedia. Sesi mungkin berakhir; buka kembali tautan rahasia atau coba lagi.",
          )}
        </p>
      )}
      <form onSubmit={send}>
        <label>
          {t("Message", "Pesan")}
          <textarea
            required
            maxLength={2000}
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <button disabled={busy || !body.trim()}>
          {busy ? t("Sending…", "Mengirim…") : t("Send message", "Kirim pesan")}
        </button>
      </form>
    </section>
  );
}
