import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { createSessionToken, sessionCookieOptions } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";

const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_SECONDS = 15 * 60;

function clientKey(request: NextRequest) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) return null;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((value) => value.trim()).filter(Boolean) ?? [];
  const candidates = process.env.NODE_ENV === "production"
    ? [request.headers.get("x-real-ip")?.trim(), forwarded.at(-1)]
    : [request.headers.get("x-real-ip")?.trim(), forwarded.at(-1), "127.0.0.1"];
  const candidate = candidates.find((value) => Boolean(value && isIP(value) !== 0));
  if (!candidate) return null;
  return createHmac("sha256", secret).update(candidate).digest("hex");
}

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 4096) return NextResponse.json({ error: "Login request is too large." }, { status: 413 });
  const configuredPassword = process.env.APP_PASSWORD;
  const secret = process.env.SESSION_SECRET;
  if (!configuredPassword || Buffer.byteLength(configuredPassword, "utf8") < 12 || !secret || Buffer.byteLength(secret, "utf8") < 32) {
    return NextResponse.json({ error: "Configure a shared password of at least 12 bytes and a SESSION_SECRET of at least 32 bytes." }, { status: 503 });
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "MealMate authentication is not available until its server database is configured." }, { status: 503 });
  }

  const rateLimitKey = clientKey(request);
  if (!rateLimitKey) return NextResponse.json({ error: "Unable to verify this request. Try again from the application host." }, { status: 503 });
  try {
    const { data: allowed, error } = await getSupabase().rpc("consume_app_login_attempt", {
      p_client_key_hash: rateLimitKey,
      p_max_attempts: LOGIN_LIMIT,
      p_window_seconds: LOGIN_WINDOW_SECONDS,
    });
    if (error) throw error;
    if (!allowed) return NextResponse.json({ error: "Too many password attempts. Try again in 15 minutes." }, { status: 429, headers: { "Retry-After": String(LOGIN_WINDOW_SECONDS) } });
  } catch {
    return NextResponse.json({ error: "MealMate could not verify login protection. Try again shortly." }, { status: 503 });
  }

  const body: unknown = await request.json().catch(() => null);
  const password = body && typeof body === "object" && "password" in body && typeof body.password === "string" ? body.password : "";
  if (Buffer.byteLength(password, "utf8") > 1024) return NextResponse.json({ error: "That password is too long." }, { status: 400 });
  const submitted = Buffer.from(password);
  const expected = Buffer.from(configuredPassword);
  const match = submitted.length === expected.length && timingSafeEqual(submitted, expected);
  if (!match) return NextResponse.json({ error: "That password doesn’t match. Try again." }, { status: 401 });

  try {
    const { error } = await getSupabase().rpc("clear_app_login_attempts", { p_client_key_hash: rateLimitKey });
    if (error) throw error;
  } catch {
    return NextResponse.json({ error: "MealMate could not complete login protection. Try again shortly." }, { status: 503 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set("mealmate_session", createSessionToken(), sessionCookieOptions());
  return response;
}
