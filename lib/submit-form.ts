// This helper runs in the browser; no backend credentials are exposed.
export async function submitForm(kind: "application" | "staff" | "inquiry", values: Record<string,string>, cv?: File | null) {
  const body = new FormData();
  body.set("kind", kind);
  for (const [name,value] of Object.entries(values)) body.set(name,value);
  if (cv) body.set("cv",cv);
  const response = await fetch("/api/submissions", { method: "POST", body });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.received !== true) {
    throw new Error(typeof result.message === "string" ? result.message : "Unable to send your details. Please try again or contact us directly.");
  }
}
