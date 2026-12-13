import "server-only";
import { createHmac } from "node:crypto";

// This opaque topic carries only an invalidation signal, never chat contents,
// identities, IDs, or guest credentials. Every read still goes through the API.
export function consultationRealtimeTopic(id: string) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return secret
    ? "consultation:" +
        createHmac("sha256", secret)
          .update("consultation-realtime:v1:" + id)
          .digest("hex")
    : null;
}
export async function broadcastConsultationChange(id: string) {
  const topic = consultationRealtimeTopic(id),
    url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!topic || !url || !key) return;
  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [
          { topic, event: "messages-changed", payload: {}, private: false },
        ],
      }),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    /* The message is already saved. Background reconciliation recovers a missed event. */
  }
}
