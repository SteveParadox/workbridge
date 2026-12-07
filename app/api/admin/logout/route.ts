import { NextResponse } from "next/server";
import { sameOrigin, sessionCookie, signOut } from "@/lib/admin-store";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  try { await signOut(); } catch { /* Always clear the local cookie. */ }
  const response = new NextResponse(null, { status: 303, headers: { Location: "/admin", "Cache-Control": "no-store" } });
  response.cookies.set(sessionCookie, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
  return response;
}
