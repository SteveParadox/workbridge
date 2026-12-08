import { NextResponse } from "next/server";
import { readBounded, BodyTooLarge } from "@/lib/request-body";
import { uuidPattern } from "@/lib/job-types";
import { company } from "@/lib/content";
import { siteOrigin } from "@/lib/seo";
import { sendApplicationNotification } from "@/lib/application-email.mjs";
import { clientBucket, configured, sameOrigin, saveSubmission, kinds, type Kind } from "@/lib/admin-store";

export const runtime = "nodejs";
const maxCv = 2 * 1024 * 1024;
const fields: Record<Kind, Record<string, number>> = {
  application: { fullName: 150, phone: 40, email: 254, position: 150 },
  staff: { fullName: 150, companyName: 200, phone: 40, email: 254, location: 250, role: 150, count: 8, startDate: 10, requirements: 3000 },
  inquiry: { fullName: 150, email: 254, phone: 40, inquiryType: 100, message: 3000 }
};
function fail(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Request not permitted.", 403);
  if (!configured()) return fail("Online submissions are currently unavailable. Please contact us directly.", 503);
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxCv + 65536) return fail("Please use a CV smaller than 2 MB.", 413);
  try {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.startsWith("multipart/form-data;")) return fail("Invalid form submission.",415);
    const bytes = await readBounded(request,maxCv + 65536);
    let form: FormData;
    try { form = await new Response(bytes,{ headers: { "Content-Type": contentType } }).formData(); }
    catch { return fail("Invalid form submission.",400); }
    const kind = form.get("kind") as Kind;
    if (!kinds.includes(kind)) return fail("Invalid submission type.", 400);
    const details: Record<string, string> = {};
    for (const [name, max] of Object.entries(fields[kind])) {
      const entry = form.get(name);
      const value = typeof entry === "string" ? entry.trim() : "";
      if ((!value && name !== "requirements") || value.length > max) {
        return fail("Please check the required fields and their lengths.", 400);
      }
      details[name] = value;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email) ||
        !/^[+()\d .-]{7,40}$/.test(details.phone)) return fail("Enter a valid email and phone number.", 400);
    if (kind === "staff" && (!/^[1-9]\d{0,5}$/.test(details.count) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(details.startDate) || !Number.isFinite(Date.parse(details.startDate)))) {
      return fail("Enter a valid staff count and start date.", 400);
    }
    const jobId = form.get("jobId");
    if (jobId !== null) {
      if (kind !== "application" || typeof jobId !== "string" || !uuidPattern.test(jobId)) return fail("Invalid vacancy reference.",400);
      const revision = form.get("jobVersion");
      if (typeof revision !== "string" || !/^[1-9]\d{0,9}$/.test(revision) || Number(revision) > 2147483647) return fail("Reload the vacancy before applying.",400);
      details.jobId = jobId.toLowerCase();
      details.jobVersion = revision;
    } else if (form.has("jobVersion")) {
      return fail("Invalid vacancy reference.",400);
    }
    let cv: { name: string; mime: string; data: string } | null = null;
    if (kind === "application") {
      const file = form.get("cv");
      if (!file || typeof file === "string" || !file.size || file.size > maxCv) return fail("Upload a CV no larger than 2 MB.", 400);
      const ext = file.name.split(".").pop()?.toLowerCase();
      const bytes = Buffer.from(await file.arrayBuffer());
      const signature = bytes.subarray(0, 8).toString("hex");
      const mime = ext === "pdf" && bytes.subarray(0, 5).toString() === "%PDF-" ? "application/pdf"
        : ext === "doc" && signature === "d0cf11e0a1b11ae1" ? "application/msword"
        : ext === "docx" && signature.startsWith("504b0304") ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : null;
      if (!mime) return fail("Upload a valid PDF, DOC or DOCX file.", 400);
      cv = { name: file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120), mime, data: bytes.toString("base64") };
    }
    const result = await saveSubmission(kind, details, cv, clientBucket(request));
    if (result === "job_changed") return fail("This vacancy has been updated. Reload the job page and review the latest details before applying.",409);
    if (result === "job_unavailable") return fail("This vacancy is no longer accepting applications. Browse our current jobs.", 409);
    if (result === "limited") return fail("Too many requests. Please try again later.", 429);
    if (typeof result !== "object" || result.status !== "ok") return fail("We could not receive your submission. Please try again or contact us directly.", 503);
    // The application is already committed. An email error must not cause the
    // applicant to retry a successful submission or create a duplicate record.
    if (kind === "application") {
      try {
        const notification = await sendApplicationNotification({
          apiKey: process.env.RESEND_API_KEY,
          from: process.env.WORKBRIDGE_EMAIL_FROM,
          to: company.email,
          submissionId: result.id,
          details,
          adminUrl: new URL("/admin?kind=application", siteOrigin).href
        });
        if (notification.status !== "accepted") {
          console.warn("WorkBridge application email not accepted", { submissionId: result.id, reason: notification.reason });
        } else {
          console.info("WorkBridge application email accepted", { submissionId: result.id });
        }
      } catch {
        console.warn("WorkBridge application email not accepted", { submissionId: result.id, reason: "unexpected-notification-failure" });
      }
    }
    return NextResponse.json({ received: true }, { status: 201 });
  } catch (error) {
    if (error instanceof BodyTooLarge) return fail("Your submission is too large. Use a CV smaller than 2 MB.",413);
    return fail("We could not receive your submission. Please try again or contact us directly.", 503);
  }
}
