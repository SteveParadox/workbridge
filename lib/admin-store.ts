import "server-only";
import { cookies } from "next/headers";
import { createHmac } from "node:crypto";
import { siteOrigin } from "@/lib/seo";
import { permitsOrigin } from "./site-origin.mjs";
import { loginBucket, parseReservation } from "./login-guard.mjs";
import { resolveCredentials, backendRequest, isUserToken } from "./supabase-credentials.mjs";

export const sessionCookie = "wb_admin_session";
export const kinds = ["application", "staff", "inquiry"] as const;
export const statuses = ["new", "reviewing", "closed"] as const;
export type Kind = (typeof kinds)[number];
export type Status = (typeof statuses)[number];
export type Submission = {
  id: string; kind: Kind; status: Status; created_at: string;
  details: Record<string, string>; cv_name: string | null;
};

function config() {
  return resolveCredentials(process.env);
}

export function configured() {
  try { config(); return true; } catch { return false; }
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const allowed = permitsOrigin(origin, request.url, process.env.WORKBRIDGE_SITE_ORIGIN, siteOrigin, process.env.NODE_ENV === "production");
  if (!allowed) console.warn("WorkBridge rejected request origin", { reason: origin === null ? "missing" : origin === "null" ? "opaque" : "not-allowed" });
  return allowed;
}

export async function backend(path: string, options: RequestInit = {}, accessToken?: string, auth = false, timeoutMs?: number) {
  const request = backendRequest(config(), path, options, accessToken, auth);
  return fetch(request.url, timeoutMs === undefined ? request.options : { ...request.options, signal: AbortSignal.timeout(timeoutMs) });
}

export class LoginProviderLimited extends Error {}

async function authorizedToken(token: string) {
  if (!isUserToken(token)) return false;
  const response = await backend("/auth/v1/user", {}, token, true);
  if (response.status === 429) throw new LoginProviderLimited();
  if (response.status === 401 || response.status === 403) return false;
  if (!response.ok) throw new Error("Authentication service unavailable");
  const user = await response.json();
  return typeof user?.id === "string" && user.id.toLowerCase() === config().admin;
}

export async function adminSession() {
  const token = cookies().get(sessionCookie)?.value;
  if (!token || !configured()) return false;
  return authorizedToken(token);
}

export async function signIn(email: string, password: string) {
  const response = await backend("/auth/v1/token?grant_type=password", {
    method: "POST", body: JSON.stringify({ email, password })
  }, undefined, true);
  if (response.status === 429) throw new LoginProviderLimited();
  if ([400,401,403,422].includes(response.status)) return null;
  if (!response.ok) throw new Error("Authentication service unavailable");
  const data = await response.json();
  if (!isUserToken(data?.access_token) || typeof data.user?.id !== "string" || data.user.id.toLowerCase() !== config().admin ||
      !(await authorizedToken(data.access_token))) return null;
  const seconds = Number(data.expires_in);
  if (!Number.isFinite(seconds) || seconds < 1) return null;
  return { token: data.access_token, maxAge: Math.min(3600, Math.floor(seconds)) };
}

export async function signOut() {
  const token = cookies().get(sessionCookie)?.value;
  if (isUserToken(token) && configured()) {
    await backend("/auth/v1/logout?scope=local", { method: "POST" }, token, true);
  }
}

export function clientBucket(request: Request) {
  // Only use the platform-provided client IP in Vercel; otherwise use a shared bucket.
  const ip = process.env.VERCEL === "1"
    ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "unknown"
    : "unknown";
  return createHmac("sha256", config().key).update(ip).digest("hex");
}

export async function saveSubmission(kind: Kind, details: Record<string, string>, cv: {name: string; mime: string; data: string} | null, bucket: string) {
  const response = await backend(details.jobId ? "/rest/v1/rpc/workbridge_submit_job" : "/rest/v1/rpc/workbridge_submit", {
    method: "POST", body: JSON.stringify({
      p_kind: kind, p_details: details, p_cv_name: cv?.name ?? null,
      p_cv_mime: cv?.mime ?? null, p_cv_data: cv?.data ?? null, p_bucket: bucket
    })
  });
  if (response.ok) {
    // The RPC returns the persisted submission UUID. Never turn a committed
    // submission into a public failure merely because its response is unreadable.
    const id: unknown = await response.json().catch(() => null);
    return { status: "ok", id: typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id.toLowerCase() : null } as const;
  }
  const error = await response.json().catch(() => ({}));
  if (error.message === "rate_limited") return "limited";
  if (error.message === "job_unavailable") return "job_unavailable";
  if (error.message === "job_changed") return "job_changed";
  return "error";
}

export async function listSubmissions(kind: Kind | null, page: number, status: Status | null, jobId: string | null = null) {
  const query = new URLSearchParams({
    select: "id,kind,status,created_at,details,cv_name",
    order: "created_at.desc,id.desc",
    limit: "26",
    offset: String(page * 25)
  });
  if (jobId) { query.set("kind", "eq.application"); query.set("details->>jobId","eq." + jobId); }
  else if (kind) query.set("kind", "eq." + kind);
  if (status) query.set("status", "eq." + status);
  const response = await backend("/rest/v1/workbridge_submissions?" + query, {
    headers: { Prefer: "count=exact" }
  });
  const range = response.headers.get("content-range");
  const totalText = range?.split("/").pop();
  const total = totalText && /^\d+$/.test(totalText) ? Number(totalText) : null;
  if (response.status === 416 && total !== null) return { records: [] as Submission[], total };
  if (!response.ok) throw new Error("Unable to load submissions");
  return { records: await response.json() as Submission[], total };
}

export async function updateStatus(id: string, status: Status, expected: Status) {
  const query = new URLSearchParams({ id: "eq." + id, status: "eq." + expected, select: "id" });
  const response = await backend("/rest/v1/workbridge_submissions?" + query, {
    method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status })
  });
  if (!response.ok) throw new Error("Unable to update submission");
  return (await response.json()).length === 1;
}

export async function getCv(id: string) {
  const response = await backend("/rest/v1/workbridge_submissions?id=eq." + id + "&select=cv_name,cv_mime,cv_data&limit=1");
  if (!response.ok) throw new Error("Unable to load attachment");
  const rows = await response.json();
  return rows[0] as { cv_name: string | null; cv_mime: string | null; cv_data: string | null } | undefined;
}

export async function reserveAdminLogin(request: Request) {
  const bucket = loginBucket(request.headers, process.env, config().key);
  const response = await backend("/rest/v1/rpc/workbridge_login_reserve", { method:"POST", body:JSON.stringify({p_bucket:bucket}) });
  if (!response.ok) throw new Error("Login protection unavailable");
  const reservation = parseReservation(await response.json());
  return reservation.allowed ? {...reservation,bucket} : reservation;
}

export async function finishAdminLogin(bucket: string, attempt: string) {
  const response = await backend("/rest/v1/rpc/workbridge_login_success", {method:"POST",body:JSON.stringify({p_bucket:bucket,p_attempt:attempt})});
  if (!response.ok || typeof (await response.json()) !== "boolean") throw new Error("Login protection unavailable");
  // False means a newer reservation already exists; do not clear its counters.
}
