import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const SESSION_COOKIE = "mealmate_session";
const SESSION_SECONDS = 60 * 60 * 24 * 14;

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || Buffer.byteLength(value, "utf8") < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters.");
  return value;
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function createSessionToken() {
  const payload = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  return `${payload}.${sign(payload)}`;
}

export function isValidSession(token: string | undefined | null) {
  if (!token) return false;
  const [expires, signature, extra] = token.split(".");
  if (!expires || !signature || extra || !/^\d+$/.test(expires) || Number(expires) <= Date.now() / 1000) return false;
  try {
    const expected = Buffer.from(sign(expires));
    const received = Buffer.from(signature);
    return received.length === expected.length && timingSafeEqual(received, expected);
  } catch {
    return false;
  }
}

export async function hasValidSession() {
  const jar = await cookies();
  return isValidSession(jar.get(SESSION_COOKIE)?.value);
}

export async function requireApiSession() {
  if (!(await hasValidSession())) {
    return NextResponse.json({ error: "Your session has expired. Unlock MealMate to continue." }, { status: 401 });
  }
  return null;
}

export function sessionCookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: SESSION_SECONDS };
}
