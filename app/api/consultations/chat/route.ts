import {
  consultationRealtimeTopic,
  broadcastConsultationChange,
} from "@/lib/consultation-realtime";
import { serverClient, validOrigin } from "@/lib/supabase/server";
const uuid = (v: unknown) =>
  typeof v === "string" &&
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const headers = { "Cache-Control": "no-store" };
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!uuid(id))
    return Response.json(
      { error: "ID tidak valid." },
      { status: 400, headers },
    );
  const c = await serverClient();
  if (!c || !(await c.auth.getUser()).data.user)
    return Response.json(
      { error: "Login diperlukan." },
      { status: 401, headers },
    );
  const access = await c
    .from("civilian_consultation_recipients")
    .select("consultation_id")
    .eq("consultation_id", id)
    .eq("recipient_id", (await c.auth.getUser()).data.user!.id)
    .maybeSingle();
  if (!access.data)
    return Response.json(
      { error: "Percakapan tidak tersedia." },
      { status: 404, headers },
    );
  const room = await c
    .from("civilian_consultations")
    .select("completed_at,history_delete_at,history_deleted_at")
    .eq("id", id)
    .single();
  if (room.error)
    return Response.json(
      { error: "Consultation unavailable" },
      { status: 503, headers },
    );
  const historyPurged =
    !!room.data.history_deleted_at ||
    !!(
      room.data.history_delete_at &&
      new Date(room.data.history_delete_at).getTime() <= Date.now()
    );
  const { data, error } = await c
    .from("consultation_messages")
    .select("id,body,sender_kind,created_at")
    .eq("consultation_id", id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(500);
  return error
    ? Response.json({ error: "Chat belum tersedia." }, { status: 503, headers })
    : Response.json(
        {
          status: room.data.completed_at ? "completed" : "open",
          completedAt: room.data.completed_at,
          historyDeleteAt: room.data.history_delete_at,
          historyPurged,
          realtimeTopic: consultationRealtimeTopic(id!),
          messages: (historyPurged ? [] : data).reverse().map((m) => ({
            id: m.id,
            body: m.body,
            sender: m.sender_kind,
            createdAt: m.created_at,
          })),
        },
        { headers },
      );
}
export async function POST(request: Request) {
  if (!validOrigin(request))
    return Response.json(
      { error: "Origin tidak valid." },
      { status: 403, headers },
    );
  const c = await serverClient();
  if (!c || !(await c.auth.getUser()).data.user)
    return Response.json(
      { error: "Login diperlukan." },
      { status: 401, headers },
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
  if (
    !uuid(b?.id) ||
    typeof b?.body !== "string" ||
    !b.body.trim() ||
    b.body.length > 2000
  )
    return Response.json(
      { error: "Pesan tidak valid." },
      { status: 400, headers },
    );
  const { error } = await c.rpc("send_consultation_message", {
    conversation_id: b.id,
    message_body: b.body.trim(),
  });
  if (!error) await broadcastConsultationChange(b.id);
  return error
    ? Response.json(
        {
          error:
            error.message === "Rate limit exceeded"
              ? "Terlalu banyak pesan. Tunggu satu menit."
              : "Pesan gagal dikirim atau akses ditolak.",
        },
        {
          status: error.message === "Rate limit exceeded" ? 429 : 403,
          headers,
        },
      )
    : Response.json({ ok: true }, { status: 201, headers });
}

export async function PATCH(request: Request) {
  if (!validOrigin(request))
    return Response.json({ error: "Invalid origin" }, { status: 403, headers });
  const c = await serverClient();
  if (!c || !(await c.auth.getUser()).data.user)
    return Response.json({ error: "Login required" }, { status: 401, headers });
  const raw = await request.text();
  if (raw.length > 1000)
    return Response.json(
      { error: "Invalid request" },
      { status: 413, headers },
    );
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return Response.json(
      { error: "Invalid request" },
      { status: 400, headers },
    );
  }
  if (!uuid(input?.id) || input.action !== "complete")
    return Response.json(
      { error: "Invalid request" },
      { status: 400, headers },
    );
  const { data, error } = await c.rpc("complete_civilian_consultation", {
    conversation_id: input.id,
  });
  if (error)
    return Response.json(
      { error: "Unable to complete consultation" },
      { status: 403, headers },
    );
  await broadcastConsultationChange(input.id);
  return Response.json(data, { headers });
}
