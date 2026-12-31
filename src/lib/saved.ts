import { cookies } from "next/headers";

// The places a visitor hearted, kept in a cookie so it works without an account. Each browser, and the Android app,
// has its own list. The server writes the cookie, because Safari deletes cookies written by the page after a week.
const NAME = "saved";
// Ids are stored without dashes: 100 of them stay under the 4 KB a cookie can hold.
export const MAX_SAVED = 100;

export async function savedIds(): Promise<string[]> {
  const raw = (await cookies()).get(NAME)?.value ?? "";
  return raw.split(".").filter((s) => /^[0-9a-f]{32}$/.test(s)).slice(0, MAX_SAVED)
    .map((s) => s.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5"));
}

/** Adds or removes one place. False when the list is full. */
export async function setSaved(id: string, on: boolean): Promise<boolean> {
  const rest = (await savedIds()).filter((x) => x !== id);
  if (on && rest.length >= MAX_SAVED) return false;
  const next = on ? [...rest, id] : rest;
  (await cookies()).set(NAME, next.map((x) => x.replaceAll("-", "")).join("."), {
    path: "/", maxAge: 365 * 24 * 60 * 60, sameSite: "lax", httpOnly: true, secure: process.env.BETTER_AUTH_URL?.startsWith("https://"),
  });
  return true;
}
