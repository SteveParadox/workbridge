import { NextResponse } from "next/server";
import { configured, sameOrigin, sessionCookie, signIn, reserveAdminLogin, finishAdminLogin } from "@/lib/admin-store";
import { readBounded } from "@/lib/request-body";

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
    // Reserve atomically before credentials are checked, even under concurrency.
    const reservation = await reserveAdminLogin(request);
    if (!reservation.allowed) return failure("limited", reservation.retryAfter);
    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/x-www-form-urlencoded") return failure();
    let form: URLSearchParams;
    try {
      form = new URLSearchParams(new TextDecoder("utf-8", { fatal: true }).decode(await readBounded(request, 8192)));
    } catch { return failure(); }
    if (form.getAll("email").length !== 1 || form.getAll("password").length !== 1) return failure();
    const email = (form.get("email") || "").trim();
    const password = form.get("password") || "";
    if (!email || !password || email.length > 254 || password.length > 256) return failure();
    const session = await signIn(email, password);
    if (!session) return failure();
    // Do not issue a cookie if the protection backend has failed.
    await finishAdminLogin(reservation.bucket, reservation.attempt);
    const response = new NextResponse(null, { status: 303, headers: { Location: "/admin", "Cache-Control": "no-store" } });
    response.cookies.set(sessionCookie, session.token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/", maxAge: session.maxAge
    });
    return response;
  } catch {
    console.warn("WorkBridge admin login unavailable");
    return failure("unavailable");
  }
}
