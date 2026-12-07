import { NextResponse } from "next/server";
import { configured, sameOrigin, sessionCookie, signIn } from "@/lib/admin-store";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  const failure = () => new NextResponse(null, { status: 303, headers: { Location: "/admin?error=login" } });
  if (!configured()) return failure();
  try {
    if (Number(request.headers.get("content-length") || 0) > 8192) return failure();
    const form = await request.formData();
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");
    if (!email || !password || email.length > 254 || password.length > 256) return failure();
    const session = await signIn(email, password);
    if (!session) return failure();
    const response = new NextResponse(null, { status: 303, headers: { Location: "/admin", "Cache-Control": "no-store" } });
    response.cookies.set(sessionCookie, session.token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/", maxAge: session.maxAge
    });
    return response;
  } catch { return failure(); }
}
