import "server-only";
import { cookies } from "next/headers";
import { createHmac } from "node:crypto";
import { siteOrigin } from "@/lib/seo";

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
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const admin = process.env.WORKBRIDGE_ADMIN_USER_ID?.trim();
  const publishable = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !admin || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(admin)) {
    throw new Error("Service unavailable");
  }
  // Modern credentials take precedence. Never silently fall back from a
  // partially configured or incorrectly typed modern key pair.
  if (publishable || secret) {
    if (!publishable?.startsWith("sb_publishable_") || !secret?.startsWith("sb_secret_") ||
        publishable.length <= "sb_publishable_".length || secret.length <= "sb_secret_".length ||
        /\s/.test(publishable) || /\s/.test(secret)) throw new Error("Service unavailable");
    return { url, key: secret, anon: publishable, admin: admin.toLowerCase(), legacy: false };
  }
  // Transitional support for deployments already using both legacy JWT keys.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const anon = process.env.SUPABASE_ANON_KEY?.trim();
  const jwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  if (!key || !anon || key === anon || !jwt.test(key) || !jwt.test(anon)) throw new Error("Service unavailable");
  return { url, key, anon, admin: admin.toLowerCase(), legacy: true };
}

export function configured() {
  try { config(); return true; } catch { return false; }
}

export function sameOrigin(request: Request) {
  const expected = process.env.WORKBRIDGE_SITE_ORIGIN || siteOrigin;
  const origin = request.headers.get("origin");
  return origin === expected ||
    (process.env.NODE_ENV !== "production" && origin === new URL(request.url).origin);
}

export async function backend(path: string, options: RequestInit = {}, accessToken?: string, auth = false) {
  const { url, key, anon, legacy } = config();
  if (!path.startsWith(auth ? "/auth/v1/" : "/rest/v1/") || (accessToken && !auth)) {
    throw new Error("Invalid backend request");
  }
  const apiKey = auth ? anon : key;
  const headers = new Headers(options.headers);
  headers.set("apikey", apiKey);
  headers.set("Content-Type", "application/json");
  headers.delete("Authorization");
  // Only a real user access token belongs in the bearer header with modern
  // API keys. The gateway derives the database role from the apikey header.
  if (accessToken) headers.set("Authorization", "Bearer " + accessToken);
  else if (legacy) headers.set("Authorization", "Bearer " + apiKey);
  return fetch(url + path, {
    ...options,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers
  });
}

async function authorizedToken(token: string) {
  const response = await backend("/auth/v1/user", {}, token, true);
  if (response.status === 401 || response.status === 403) return false;
  if (!response.ok) throw new Error("Authentication service unavailable");
  const user = await response.json();
  return user.id === config().admin;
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
  if (!response.ok) return null;
  const data = await response.json();
  if (!data.access_token || data.user?.id !== config().admin ||
      !(await authorizedToken(data.access_token))) return null;
  return { token: String(data.access_token), maxAge: Math.max(1, Math.min(3600, Number(data.expires_in) || 3600)) };
}

export async function signOut() {
  const token = cookies().get(sessionCookie)?.value;
  if (token && configured()) {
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
  if (response.ok) return "ok";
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
