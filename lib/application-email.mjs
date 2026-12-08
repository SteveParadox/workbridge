const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mailboxPattern = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const singleLine = (value) => String(value ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ");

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
    if (!response.ok) return { status: "failed", reason: "provider-http-" + response.status };
    const data = await response.json();
    if (typeof data?.id !== "string" || !data.id) return { status: "failed", reason: "provider-response-invalid" };
    return { status: "accepted" };
  } catch {
    return { status: "failed", reason: "provider-request-failed" };
  }
}
