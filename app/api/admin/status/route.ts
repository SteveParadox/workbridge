import { NextResponse } from "next/server";
import { uuidPattern } from "@/lib/job-types";
import { adminSession, sameOrigin, kinds, statuses, updateStatus, type Kind, type Status } from "@/lib/admin-store";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  const query = new URLSearchParams();
  function redirect(result: "saved" | "conflict" | "error" | "expired") {
    query.set("result", result);
    return new NextResponse(null, { status: 303, headers: { Location: "/admin?" + query, "Cache-Control": "private, no-store" } });
  }
  try {
    if (!(await adminSession())) return redirect("expired");
    if (Number(request.headers.get("content-length") || 0) > 8192) return redirect("error");
    const data = await request.formData();
    const filterJob = data.get("filterJob");
    if (typeof filterJob === "string" && uuidPattern.test(filterJob)) query.set("job",filterJob.toLowerCase());
    const kind = data.get("filterKind") as Kind;
    const filterStatus = data.get("filterStatus") as Status;
    const page = Number(data.get("page"));
    if (kinds.includes(kind)) query.set("kind", kind);
    if (statuses.includes(filterStatus)) query.set("status", filterStatus);
    if (Number.isInteger(page) && page > 0 && page <= 10000) query.set("page", String(page));
    const id = String(data.get("id") || "");
    const status = data.get("status") as Status;
    const expected = data.get("expectedStatus") as Status;
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id) || !statuses.includes(status) || !statuses.includes(expected)) return redirect("error");
    return redirect(await updateStatus(id, status, expected) ? "saved" : "conflict");
  } catch { return redirect("error"); }
}
