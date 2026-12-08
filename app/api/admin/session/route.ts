import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { configured, sameOrigin, sessionCookie, signIn, reserveAdminLogin, finishAdminLogin, LoginProviderLimited } from "@/lib/admin-store";
import { readBounded } from "@/lib/request-body";
import { parseLoginForm } from "@/lib/login-guard.mjs";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const reference = randomUUID();
  if (!sameOrigin(request)) {
    console.warn("WorkBridge admin login rejected", { reference, reason: "origin-rejected" });
    return new NextResponse("Sign-in request not permitted. Open the administrator page directly and try again. Support reference: " + reference, { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
  // Only fixed diagnostic categories and a random correlation ID are logged.
  // Never log credentials, email, IP, headers, tokens or raw provider responses.
  const failure = (error: string, reason: string, retryAfter?: number) => {
    console.warn("WorkBridge admin login rejected", { reference, reason });
    const query = new URLSearchParams({ error, ref: reference });
    const headers = new Headers({ Location: "/admin?" + query.toString(), "Cache-Control": "no-store" });
    if (retryAfter !== undefined) headers.set("Retry-After", String(retryAfter));
    return new NextResponse(null, { status: 303, headers });
  };
  if (!configured()) return failure("unavailable", "configuration-unavailable");
  let stage = "form";
  try {
    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/x-www-form-urlencoded") return failure("form", "unsupported-content-type");
    let credentials;
    try {
      credentials = parseLoginForm(new TextDecoder("utf-8", { fatal: true }).decode(await readBounded(request, 8192)));
    } catch { return failure("form", "form-read-rejected"); }
    if (!credentials) return failure("form", "form-validation-rejected");
    stage = "limiter-reserve";
    const reservation = await reserveAdminLogin(request);
    if (!reservation.allowed) return failure("limited", "workbridge-rate-limit", reservation.retryAfter);
    stage = "provider-authentication";
    const session = await signIn(credentials.email, credentials.password);
    if (session.kind !== "authenticated") {
      return failure(session.kind === "limited" ? "provider-limited" : session.kind === "unavailable" ? "unavailable" : "login", session.reason);
    }
    stage = "limiter-finish";
    await finishAdminLogin(reservation.bucket, reservation.attempt);
    stage = "session-cookie";
    const response = new NextResponse(null, { status: 303, headers: { Location: "/admin?" + new URLSearchParams({ result: "signed-in", ref: reference }).toString(), "Cache-Control": "no-store" } });
    response.cookies.set(sessionCookie, session.token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/", maxAge: session.maxAge
    });
    console.info("WorkBridge admin login accepted", { reference });
    return response;
  } catch (error) {
    if (error instanceof LoginProviderLimited) return failure("provider-limited", "provider-rate-limit");
    return failure("unavailable", stage + "-unavailable");
  }
}
