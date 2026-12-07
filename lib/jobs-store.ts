import "server-only";
import { backend } from "@/lib/admin-store";
import { lagosToday, uuidPattern, type Job, type JobInput, type JobState } from "@/lib/job-types";

const selection = "id,title,employer,location,employment_type,salary,description,requirements,deadline,status,created_at,published_at,version";
export async function listJobs(page: number, publicOnly: boolean, state?: JobState) {
  const params = new URLSearchParams({
    select: selection, order: publicOnly ? "published_at.desc,id.desc" : "created_at.desc,id.desc",
    limit: "21", offset: String(page * 20)
  });
  if (publicOnly) {
    params.set("status","eq.published");
    params.set("or", "(deadline.is.null,deadline.gte." + lagosToday() + ")");
  } else if (state) params.set("status","eq." + state);
  const response = await backend("/rest/v1/workbridge_jobs?" + params);
  if (response.status === 416) return { jobs: [], hasNext: false };
  if (!response.ok) throw new Error("Unable to load vacancies");
  const rows = await response.json() as Job[];
  return { jobs: rows.slice(0,20), hasNext: rows.length > 20 };
}

export async function findJob(id: string, publicOnly: boolean) {
  if (!uuidPattern.test(id)) return null;
  const params = new URLSearchParams({ select: selection, id: "eq." + id, limit: "1" });
  if (publicOnly) {
    params.set("status","eq.published");
    params.set("or","(deadline.is.null,deadline.gte." + lagosToday() + ")");
  }
  const response = await backend("/rest/v1/workbridge_jobs?" + params);
  if (!response.ok) throw new Error("Unable to load vacancy");
  return (await response.json() as Job[])[0] || null;
}

export async function saveJob(input: JobInput, status: JobState, id: string | null, version: number | null, operation: string) {
  const response = await backend("/rest/v1/rpc/workbridge_save_job", {
    method: "POST", body: JSON.stringify({ p_id: id, p_version: version, p_operation: operation, p_input: input, p_status: status })
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    if (error.message === "job_conflict") return null;
    if (error.message === "job_expired") throw new Error("job_expired");
    throw new Error("Unable to save vacancy");
  }
  const rows = await response.json() as Pick<Job,"id"|"version"|"status">[];
  return rows[0] || null;
}

export async function listPublicJobIds() {
  const params = new URLSearchParams({
    select: "id", status: "eq.published", or: "(deadline.is.null,deadline.gte." + lagosToday() + ")",
    order: "published_at.desc,id.desc", limit: "1000"
  });
  const response = await backend("/rest/v1/workbridge_jobs?" + params);
  if (!response.ok) throw new Error("Unable to load vacancy URLs");
  const rows = await response.json() as { id: string }[];
  return rows.map(row => row.id).filter(id => uuidPattern.test(id));
}
