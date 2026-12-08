const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mailboxPattern = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const singleLine = (value) => String(value ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g, " ");

export function notificationConfigured(apiKey, from, to) {
  return Boolean(apiKey?.trim() && from?.trim() && mailboxPattern.test(from.trim()) && mailboxPattern.test(to));
}

function retryDelay(value) {
  if (!value) return 60;
  const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value)-Date.now())/1000);
  return Number.isFinite(seconds) ? Math.max(60,Math.min(82800,seconds)) : 60;
}

export async function sendApplicationNotification({ apiKey, from, to, submissionId, details, adminUrl }, fetcher = fetch) {
  if (!apiKey?.trim() || !from?.trim()) return { status: "skipped", reason: "email-not-configured" };
  const sender = from.trim();
  if (!mailboxPattern.test(sender) || !mailboxPattern.test(to)) return { status: "skipped", reason: "email-address-invalid" };
  if (typeof submissionId !== "string" || !uuidPattern.test(submissionId)) return { status: "skipped", reason: "submission-reference-missing" };
  const text = [
    "A new job application has been received through the WorkBridge website.",
    "",
    "Applicant: " + singleLine(details.fullName),
    "Position: " + singleLine(details.position),
    "Email: " + singleLine(details.email),
    "Phone: " + singleLine(details.phone),
    "Application reference: " + submissionId.toLowerCase(),
    "",
    "Review the full application and download the CV in the secure administrator dashboard:",
    adminUrl,
    "",
    "This notification was generated automatically by WorkBridge."
  ].join("\n");
  try {
    const response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + apiKey.trim(),
        "Content-Type": "application/json",
        "Idempotency-Key": "workbridge-application/" + submissionId.toLowerCase()
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({ from: "WorkBridge <" + sender + ">", to: [to], subject: "WorkBridge: New job application", text })
    });
    if (!response.ok) {
      const error = response.status === 409 ? await response.json().catch(() => null) : null;
      const retryable = response.status === 408 || response.status === 429 || response.status >= 500 ||
        (response.status === 409 && error?.name === "concurrent_idempotent_requests");
      return { status: "failed", reason: "provider-http-" + response.status, retryable, retryAfter: retryDelay(response.headers.get("retry-after")) };
    }
    const data = await response.json();
    if (typeof data?.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(data.id)) return { status: "failed", reason: "provider-response-invalid", retryable: true, retryAfter: 60 };
    return { status: "accepted", providerId: data.id };
  } catch {
    return { status: "failed", reason: "provider-request-failed", retryable: true, retryAfter: 60 };
  }
}
