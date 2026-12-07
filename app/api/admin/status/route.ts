import { NextResponse } from "next/server";
import { adminSession, sameOrigin, statuses, updateStatus, type Status } from "@/lib/admin-store";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  const redirect = (ok: boolean) => new NextResponse(null, { status: 303, headers: { Location: ok ? "/admin" : "/admin?error=update", "Cache-Control": "no-store" } });
  try {
    if (!(await adminSession())) return new NextResponse(null, { status: 401 });
    if (Number(request.headers.get("content-length") || 0) > 8192) return redirect(false);
    const data = await request.formData();
    const id = String(data.get("id") || "");
    const status = data.get("status") as Status;
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id) || !statuses.includes(status)) return redirect(false);
    return redirect(await updateStatus(id,status));
  } catch { return redirect(false); }
}
