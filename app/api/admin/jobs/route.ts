import { NextResponse } from "next/server";
import { readBounded, BodyTooLarge } from "@/lib/request-body";
import { adminSession, sameOrigin } from "@/lib/admin-store";
import { saveJob } from "@/lib/jobs-store";
import { jobTypes, jobStates, lagosToday, uuidPattern, type JobInput, type JobState, type JobType } from "@/lib/job-types";

const limits = { title: 150, employer: 150, location: 150, salary: 120, description: 8000, requirements: 5000, deadline: 10 } as const;
function fail(message: string, status: number) {
  return NextResponse.json({ message }, { status, headers: { "Cache-Control": "private, no-store" } });
}
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Request not permitted.",403);
  try {
    if (!(await adminSession())) return fail("Your session has expired. Sign in again before saving.",401);
    if (!request.headers.get("content-type")?.startsWith("application/json")) return fail("Invalid request.",415);
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(await readBounded(request, 64000));
    let data;
    try { data = JSON.parse(raw); } catch { return fail("Invalid request.",400); }
    if (!data || typeof data !== "object" || Array.isArray(data)) return fail("Invalid request.",400);
    const status = data.status as JobState;
    const type = data.employment_type as JobType;
    if (!jobStates.includes(status) || !jobTypes.includes(type)) return fail("Choose a valid employment type and status.",400);
    const operation = data.operation;
    if (typeof operation !== "string" || !uuidPattern.test(operation)) return fail("Invalid save reference.",400);
    const id = data.id === null ? null : data.id;
    const version = data.version === null ? null : data.version;
    if (id !== null && (typeof id !== "string" || !uuidPattern.test(id) || !Number.isSafeInteger(version) || version < 1)) return fail("Invalid job revision.",400);
    if (id === null && (version !== null || status === "closed")) return fail("Invalid new job status.",400);
    const input = { employment_type: type } as JobInput;
    for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
      if (typeof data[key] !== "string" || data[key].length > limits[key]) return fail("Check field lengths and try again.",400);
      input[key] = data[key].trim();
    }
    if (!input.title) return fail("Enter a job title.",400);
    if (input.deadline) {
      const date = new Date(input.deadline + "T00:00:00Z");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.deadline) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== input.deadline) return fail("Enter a valid deadline.",400);
    }
    if (status === "published" && (!input.location || !input.description || (input.deadline && input.deadline < lagosToday()))) return fail("To publish, enter a location and description, and use a current or future deadline.",400);
    const saved = await saveJob(input,status,id,version,operation);
    if (!saved) return fail("This job changed in another tab. Reload the latest version before saving.",409);
    return NextResponse.json(saved, { status: id ? 200 : 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof BodyTooLarge) return fail("Job details are too long.",413);
    if (error instanceof Error && error.message === "job_expired") return fail("The application deadline has passed.",400);
    return fail("Unable to save the job. Please try again.",503);
  }
}
