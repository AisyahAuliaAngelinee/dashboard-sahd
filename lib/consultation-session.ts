import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
export const consultationCookie = "sahd-civilian-chat";
export const consultationSessionSeconds = 367 * 24 * 60 * 60;
export const validGuestToken = (s: unknown): s is string =>
  typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
export const hashGuestToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export const createGuestToken = () => randomBytes(32).toString("hex");
export async function guestHash() {
  const token = (await cookies()).get(consultationCookie)?.value;
  return validGuestToken(token) ? hashGuestToken(token) : null;
}
export async function setGuestSession(token: string) {
  const history = [token, ...(await guestTokens())]
    .filter((t, i, a) => a.indexOf(t) === i)
    .slice(0, inboxLimit);
  (await cookies()).set(consultationHistoryCookie, history.join("."), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/public/consultation-chat",
    maxAge: consultationSessionSeconds,
  });
  (await cookies()).set(consultationCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/public/consultation-chat",
    maxAge: consultationSessionSeconds,
  });
}
export const privateConversationHeaders = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

export const consultationHistoryCookie = "sahd-civilian-inbox";
/** How many earlier consultations the inbox cookie remembers on this device (65 bytes each). */
const inboxLimit = 20;
export async function guestTokens() {
  const jar = await cookies();
  return [
    ...new Set(
      [
        jar.get(consultationCookie)?.value,
        ...(jar.get(consultationHistoryCookie)?.value || "").split("."),
      ].filter(validGuestToken),
    ),
  ].slice(0, inboxLimit);
}
