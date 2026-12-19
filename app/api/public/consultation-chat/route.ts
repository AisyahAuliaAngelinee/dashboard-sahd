import {
  consultationRealtimeTopic,
  broadcastConsultationChange,
} from "@/lib/consultation-realtime";
import { cookies } from "next/headers";
import { serviceClient } from "@/lib/supabase/service";
import { validOrigin } from "@/lib/supabase/server";
import {
  consultationCookie,
  consultationHistoryCookie,
  guestTokens,
  guestHash,
  hashGuestToken,
  validGuestToken,
  setGuestSession,
  privateConversationHeaders as headers,
} from "@/lib/consultation-session";
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("view") === "inbox") {
    const c = serviceClient();
    if (!c)
      return Response.json(
        { error: "Service unavailable" },
        { status: 503, headers },
      );
    const conversations = await Promise.all(
      (await guestTokens()).map(async (token) => {
        const { data, error } = await c.rpc("read_civilian_conversation", {
          token_hash: hashGuestToken(token),
        });
        if (error || !data) return null;
        const { messages, ...summary } = data;
        return summary;
      }),
    );
    return Response.json(
      { conversations: conversations.filter(Boolean) },
      { headers },
    );
  }

  const hash = await guestHash();
  if (!hash)
    return Response.json(
      { error: "Buka tautan rahasia konsultasi Anda." },
      { status: 401, headers },
    );
  const c = serviceClient();
  if (!c)
    return Response.json(
      { error: "Layanan belum tersedia." },
      { status: 503, headers },
    );
  const { data, error } = await c.rpc("read_civilian_conversation", {
    token_hash: hash,
  });
  if (
    data &&
    new URL(request.url).searchParams.has("id") &&
    data.id !== new URL(request.url).searchParams.get("id")
  )
    return Response.json(
      { error: "Conversation changed. Select it again." },
      { status: 409, headers },
    );
  return error
    ? Response.json(
        { error: "Tautan tidak valid atau sudah kedaluwarsa." },
        { status: 404, headers },
      )
    : Response.json(
        { ...data, realtimeTopic: consultationRealtimeTopic(data.id) },
        { headers },
      );
}
export async function POST(request: Request) {
  if (!validOrigin(request))
    return Response.json(
      { error: "Origin tidak valid." },
      { status: 403, headers },
    );
  const raw = await request.text();
  if (raw.length > 12000)
    return Response.json(
      { error: "Pesan terlalu panjang." },
      { status: 413, headers },
    );
  let b;
  try {
    b = JSON.parse(raw);
  } catch {
    return Response.json(
      { error: "Input tidak valid." },
      { status: 400, headers },
    );
  }
  if (!b || typeof b !== "object" || Array.isArray(b))
    return Response.json(
      { error: "Input tidak valid." },
      { status: 400, headers },
    );
  const c = serviceClient();
  if (!c)
    return Response.json(
      { error: "Layanan belum tersedia." },
      { status: 503, headers },
    );
  if (b?.action === "select") {
    for (const token of await guestTokens()) {
      const { data, error } = await c.rpc("read_civilian_conversation", {
        token_hash: hashGuestToken(token),
      });
      if (!error && data?.id === b.id) {
        await setGuestSession(token);
        return Response.json({ ok: true }, { headers });
      }
    }
    return Response.json(
      { error: "Conversation unavailable" },
      { status: 404, headers },
    );
  }
  if (b?.action === "restore") {
    if (!validGuestToken(b.token))
      return Response.json(
        { error: "Tautan tidak valid." },
        { status: 400, headers },
      );
    const { data, error } = await c.rpc("read_civilian_conversation", {
      token_hash: hashGuestToken(b.token),
    });
    if (error || !data)
      return Response.json(
        { error: "Tautan tidak valid atau sudah kedaluwarsa." },
        { status: 404, headers },
      );
    await setGuestSession(b.token);
    // The id lets the widget open the restored chat directly.
    return Response.json({ ok: true, id: data.id }, { headers });
  }
  const hash = await guestHash();
  if (!hash)
    return Response.json(
      { error: "Sesi konsultasi tidak tersedia." },
      { status: 401, headers },
    );
  const conversation = await c.rpc("read_civilian_conversation", {
    token_hash: hash,
  });
  if (conversation.error)
    return Response.json(
      { error: "Percakapan tidak tersedia." },
      { status: 404, headers },
    );
  if (b.id && conversation.data.id !== b.id)
    return Response.json(
      { error: "Conversation changed. Select it again." },
      { status: 409, headers },
    );
  if (b?.action === "read") {
    const seen = typeof b.seenAt === "string" ? new Date(b.seenAt) : null;
    if (!seen || Number.isNaN(seen.getTime()))
      return Response.json(
        { error: "Waktu tidak valid." },
        { status: 400, headers },
      );
    const { error } = await c.rpc("mark_civilian_conversation_read", {
      token_hash: hash,
      seen_at: seen.toISOString(),
    });
    return Response.json(
      { ok: !error },
      { status: error ? 503 : 200, headers },
    );
  }
  if (typeof b?.body !== "string" || !b.body.trim() || b.body.length > 2000)
    return Response.json(
      { error: "Pesan wajib diisi, maksimal 2000 karakter." },
      { status: 400, headers },
    );
  const { error } = await c.rpc("send_consultation_message", {
    conversation_id: conversation.data.id,
    message_body: b.body.trim(),
    guest_hash: hash,
  });
  if (!error) await broadcastConsultationChange(conversation.data.id);
  return error
    ? Response.json(
        {
          error:
            error.message === "Rate limit exceeded"
              ? "Terlalu banyak pesan. Tunggu satu menit."
              : "Pesan gagal dikirim.",
        },
        {
          status: error.message === "Rate limit exceeded" ? 429 : 403,
          headers,
        },
      )
    : Response.json({ ok: true }, { status: 201, headers });
}
export async function DELETE(request: Request) {
  if (!validOrigin(request))
    return Response.json({ error: "Origin tidak valid." }, { status: 403 });
  (await cookies()).set(consultationHistoryCookie, "", {
    path: "/api/public/consultation-chat",
    maxAge: 0,
  });
  (await cookies()).set(consultationCookie, "", {
    path: "/api/public/consultation-chat",
    maxAge: 0,
  });
  return Response.json({ ok: true }, { headers });
}
