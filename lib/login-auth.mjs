import { isUserToken } from "./supabase-credentials.mjs";

const rejectionCodes = new Set([
  "invalid_credentials", "email_not_confirmed", "user_banned",
  "user_not_found", "email_provider_disabled", "provider_disabled",
  "captcha_failed", "validation_failed", "session_not_found",
  "unexpected_failure", "request_timeout", "over_request_rate_limit",
  "over_email_send_rate_limit", "over_sms_send_rate_limit",
  "too_many_requests", "reauthentication_needed", "reauthentication_not_valid"
]);
const limitedCodes = new Set(["over_request_rate_limit", "over_email_send_rate_limit", "over_sms_send_rate_limit", "too_many_requests"]);
const unavailableCodes = new Set(["unexpected_failure", "request_timeout", "email_provider_disabled", "provider_disabled"]);
const fail = (kind, reason) => ({ kind, reason });

export async function evaluateLoginResponse(response, adminId, verifyToken) {
  if (response.status === 429) return fail("limited", "provider-rate-limit");
  if (!response.ok) {
    if (![400, 401, 403, 422].includes(response.status)) return fail("unavailable", "provider-http-unavailable");
    const data = await response.json().catch(() => null);
    const code = typeof data?.error_code === "string" && rejectionCodes.has(data.error_code) ? data.error_code : null;
    if (code && limitedCodes.has(code)) return fail("limited", "provider-" + code);
    if (code && unavailableCodes.has(code)) return fail("unavailable", "provider-" + code);
    return fail("rejected", code ? "provider-" + code : "provider-rejected-" + response.status);
  }
  const data = await response.json().catch(() => null);
  if (!isUserToken(data?.access_token)) return fail("unavailable", "provider-token-invalid");
  if (typeof data?.user?.id !== "string") return fail("unavailable", "provider-user-invalid");
  if (data.user.id.toLowerCase() !== adminId) return fail("rejected", "administrator-mismatch");
  const seconds = data.expires_in;
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 1)
    return fail("unavailable", "session-expiry-invalid");
  if (!(await verifyToken(data.access_token))) return fail("rejected", "session-verification-rejected");
  return { kind: "authenticated", token: data.access_token, maxAge: Math.min(3600, Math.floor(seconds)) };
}
