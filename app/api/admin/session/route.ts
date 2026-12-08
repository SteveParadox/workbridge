import { NextResponse } from "next/server";
import { configured, sameOrigin, sessionCookie, signIn, reserveAdminLogin, finishAdminLogin, LoginProviderLimited } from "@/lib/admin-store";
import { readBounded } from "@/lib/request-body";
import { parseLoginForm } from "@/lib/login-guard.mjs";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  const failure = (error = "login", retryAfter?: number) => {
    const headers = new Headers({ Location: "/admin?error=" + error, "Cache-Control": "no-store" });
    if (retryAfter !== undefined) headers.set("Retry-After", String(retryAfter));
    return new NextResponse(null, { status: 303, headers });
  };
  if (!configured()) return failure("unavailable");
  try {
    // Reject malformed requests before allocating shared authentication capacity.
    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/x-www-form-urlencoded") return failure();
    let credentials;
    try {
      credentials = parseLoginForm(new TextDecoder("utf-8", { fatal: true }).decode(await readBounded(request, 8192)));
    } catch { return failure(); }
    if (!credentials) return failure();
    // Reserve atomically before checking any well-formed credentials.
    const reservation = await reserveAdminLogin(request);
    if (!reservation.allowed) return failure("limited", reservation.retryAfter);
    const session = await signIn(credentials.email, credentials.password);
    if (!session) return failure();
    // Do not issue a cookie if the protection backend has failed.
    await finishAdminLogin(reservation.bucket, reservation.attempt);
    const response = new NextResponse(null, { status: 303, headers: { Location: "/admin", "Cache-Control": "no-store" } });
    response.cookies.set(sessionCookie, session.token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/", maxAge: session.maxAge
    });
    return response;
  } catch (error) {
    if (error instanceof LoginProviderLimited) return failure("provider-limited");
    console.warn("WorkBridge admin login unavailable");
    return failure("unavailable");
  }
}
