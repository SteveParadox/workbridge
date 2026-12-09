import "server-only";
import { createHash } from "node:crypto";
import { backend } from "@/lib/admin-store";
import { company } from "@/lib/content";
import { siteOrigin } from "@/lib/seo";
import { notificationConfigured, sendApplicationNotification, sendStaffNotification } from "@/lib/application-email.mjs";
import { uuidPattern } from "@/lib/job-types";

export type EmailState = "pending" | "sending" | "retry" | "accepted" | "review";
export type EmailStatus = { submission_id: string; state: EmailState; attempts: number; next_attempt_at: string; lease_until: string | null; reason: string | null };

export async function listEmailStatuses(ids: string[]) {
  const map = new Map<string, EmailStatus>();
  if (!ids.length) return map;
  if (ids.length > 25 || ids.some(id => !uuidPattern.test(id))) throw new Error("Invalid notification query");
  const query = new URLSearchParams({ select:"submission_id,state,attempts,next_attempt_at,lease_until,reason", submission_id:"in.("+ids.join(",")+")" });
  const response = await backend("/rest/v1/workbridge_application_email?"+query, {}, undefined, false, 3000);
  if (!response.ok) throw new Error("Email status unavailable");
  const rows = await response.json() as EmailStatus[];
  for (const row of rows) map.set(row.submission_id,row);
  return map;
}

export type NotificationKind = "application" | "staff";

export async function processApplicationEmail(id: string | null, kind: NotificationKind = "application"): Promise<"accepted"|"pending"|"busy"|"review"|"missing"|"error"> {
  if (!id || !uuidPattern.test(id) || (kind !== "application" && kind !== "staff")) return "missing";
  const apiKey=process.env.RESEND_API_KEY, from=process.env.WORKBRIDGE_EMAIL_FROM, to=company.email;
  if (!notificationConfigured(apiKey,from,to)) return "pending";
  const adminUrl=new URL("/admin?kind="+kind,siteOrigin).href;
  // Stop retries if sender, recipient or template changes after the first attempt.
  const configHash=createHash("sha256").update(JSON.stringify([kind+"-v1",apiKey!.trim(),from!.trim(),to,adminUrl])).digest("hex");
  try {
    const response=await backend(kind === "staff" ? "/rest/v1/rpc/workbridge_claim_staff_email" : "/rest/v1/rpc/workbridge_claim_application_email", {method:"POST",body:JSON.stringify({p_id:id,p_config_hash:configHash})}, undefined,false,3000);
    if (!response.ok) throw new Error("claim unavailable");
    const claim=await response.json();
    if (["accepted","busy","review","missing"].includes(claim?.state)) return claim.state;
    if (claim?.state!=="claimed" || typeof claim.token!=="string" || !uuidPattern.test(claim.token) || !Number.isInteger(claim.attempts) || claim.attempts<1 || claim.attempts>5 || !claim.details || typeof claim.details!=="object" || Array.isArray(claim.details)) throw new Error("invalid claim");
    const send = kind === "staff" ? sendStaffNotification : sendApplicationNotification;
    const result=await send({apiKey,from,to,submissionId:id,details:claim.details,adminUrl});
    const state=result.status==="accepted" ? "accepted" : result.status==="failed" && result.retryable && claim.attempts < 5 ? "retry" : "review";
    const finish=await backend("/rest/v1/rpc/workbridge_finish_application_email", {method:"POST",body:JSON.stringify({
      p_id:id,p_token:claim.token,p_state:state,p_reason:result.status==="accepted"?null:result.reason,
      p_provider_id:result.status==="accepted"?result.providerId:null,p_delay:result.status==="failed"?result.retryAfter:60
    })},undefined,false,3000);
    if (!finish.ok || await finish.json()!==true) throw new Error("completion unavailable");
    console.info("WorkBridge submission email state", {submissionId:id,kind,state});
    return state==="retry"?"pending":state;
  } catch {
    // A durable claim remains recoverable after its lease expires. Do not
    // send outside the claim path even if the database is unavailable.
    console.warn("WorkBridge submission email processing unavailable",{submissionId:id,kind});
    return "error";
  }
}
