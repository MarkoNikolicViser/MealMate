import { NextRequest, NextResponse } from "next/server";
import { isValidSession, SESSION_COOKIE } from "@/lib/session";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (pathname === "/access" || pathname.startsWith("/api/")) return NextResponse.next();
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) {
    const destination = new URL("/access", request.url);
    destination.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(destination);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"] };
