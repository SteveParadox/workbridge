import { NextResponse } from "next/server";
import { adminSession, getCv } from "@/lib/admin-store";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    if (!(await adminSession())) return new NextResponse(null, { status: 401 });
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(params.id)) return new NextResponse(null, { status: 404 });
    const cv = await getCv(params.id);
    if (!cv?.cv_data || !cv.cv_name) return new NextResponse(null, { status: 404 });
    const name = cv.cv_name.replace(/[^a-zA-Z0-9._-]/g, "_");
    return new NextResponse(new Uint8Array(Buffer.from(cv.cv_data,"base64")), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="' + name + '"',
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow"
      }
    });
  } catch { return new NextResponse(null, { status: 503 }); }
}
