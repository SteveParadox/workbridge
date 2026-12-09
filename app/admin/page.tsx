import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { uuidPattern } from "@/lib/job-types";
import Image from "next/image";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, CheckCircle2, ChevronDown, CircleAlert, Download, Inbox, LayoutDashboard, LockKeyhole, Mail, ShieldCheck, Users } from "lucide-react";
import { adminSession, configured, kinds, statuses, listSubmissions, type Kind, type Status, type Submission } from "@/lib/admin-store";
import { PasswordInput, PrivatePageGuard, SubmitButton } from "@/components/admin/AdminControls";
import { listEmailStatuses, type EmailStatus } from "@/lib/application-email-store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Administration",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } }
};

const categories = [
  { value: null, label: "All submissions", icon: Inbox },
  { value: "application", label: "Job applications", icon: Users },
  { value: "staff", label: "Staff requests", icon: BriefcaseBusiness },
  { value: "inquiry", label: "Inquiries", icon: Mail }
] as const;

const kindLabels: Record<Kind, string> = { application: "Job application", staff: "Staff request", inquiry: "Inquiry" };
const statusLabels: Record<Status, string> = { new: "New", reviewing: "In review", closed: "Closed" };
const statusStyles: Record<Status, string> = {
  new: "bg-blue-50 text-blue-800 ring-blue-200",
  reviewing: "bg-amber-50 text-amber-900 ring-amber-200",
  closed: "bg-emerald-50 text-emerald-800 ring-emerald-200"
};
const fieldLabels: Record<string, string> = {
  jobId: "Vacancy reference", fullName: "Full name", email: "Email address", phone: "Phone number", position: "Position",
  companyName: "Company", location: "Work location", role: "Role", count: "Number of staff",
  startDate: "Start date", requirements: "Requirements", inquiryType: "Inquiry type", message: "Message"
};
const fieldOrder = Object.keys(fieldLabels);
const primary = "rounded-lg bg-navy px-5 py-2.5 text-sm font-bold text-white transition hover:bg-navy-mid";
const secondary = "rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-navy transition hover:border-navy";

function first(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}

function adminUrl(kind: Kind | null, status: Status | null, page = 0, jobId: string | null = null) {
  const params = new URLSearchParams();
  if (jobId) params.set("job",jobId);
  if (kind) params.set("kind", kind);
  if (status) params.set("status", status);
  if (page > 0) params.set("page", String(page));
  return "/admin" + (params.toString() ? "?" + params.toString() : "");
}

function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Image src="/logo.jpg" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-lg object-cover" />
      <div className="min-w-0">
        <p className={"text-sm font-black tracking-[0.12em] " + (dark ? "text-white" : "text-navy")}>WORKBRIDGE</p>
        <p className={"mt-0.5 text-xs " + (dark ? "text-white/70" : "text-muted")}>Administration portal</p>
      </div>
    </div>
  );
}

function Notice({ children, success = false }: { children: React.ReactNode; success?: boolean }) {
  const Icon = success ? CheckCircle2 : CircleAlert;
  return (
    <div role={success ? "status" : "alert"} className={"flex items-start gap-3 rounded-xl border p-4 text-sm leading-6 " + (success ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-950")}>
      <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

function SignIn({ enabled, unavailable, expired, failed, limited, providerLimited, loginUnavailable, formFailed, sessionFailed, reference }: { enabled: boolean; unavailable: boolean; expired: boolean; failed: boolean; limited: boolean; providerLimited: boolean; loginUnavailable: boolean; formFailed: boolean; sessionFailed: boolean; reference?: string }) {
  return (
    <section className="min-h-screen bg-paper p-4 sm:p-8">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <Brand />
        <a href="/" className="focus-ring inline-flex shrink-0 items-center gap-2 rounded-lg p-2 text-sm font-semibold text-navy hover:bg-white">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /><span>Website</span>
        </a>
      </div>
      <div className="mx-auto mt-10 grid max-w-5xl overflow-hidden rounded-2xl border border-line bg-white shadow-lift lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative overflow-hidden bg-navy-deep p-7 sm:p-12">
          <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,#123B67_0%,transparent_75%)]" />
          <div className="relative">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-gold-light"><ShieldCheck aria-hidden="true" size={25} /></div>
            <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-gold-light">Private workspace</p>
            <h1 className="mt-3 text-3xl font-black leading-tight text-white sm:text-4xl">Manage your business in one place.</h1>
            <p className="mt-4 max-w-sm text-sm leading-7 text-white/75">Review job applications, staffing requests and customer inquiries securely.</p>
            <div className="mt-8 hidden space-y-4 lg:block">
              {[{ icon: Users, label: "Candidate applications" }, { icon: BriefcaseBusiness, label: "Employer requests" }, { icon: Mail, label: "Customer inquiries" }].map(({ icon: Icon, label }) => (
                <div key={label} className="flex items-center gap-3 text-sm text-white/90"><Icon aria-hidden="true" className="h-5 w-5 text-gold-light" />{label}</div>
              ))}
            </div>
          </div>
        </div>
        <div className="p-6 sm:p-12">
          <div className="mb-7">
            <h2 className="text-2xl font-black tracking-tight text-navy-deep">Administrator sign in</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Use your authorized WorkBridge account to continue.</p>
          </div>
          {!enabled ? <Notice>Administration is temporarily unavailable. Please try again later.</Notice> : (
            <>
            <form action="/api/admin/session" method="post" encType="application/x-www-form-urlencoded" acceptCharset="UTF-8" className="grid gap-5">
              {unavailable ? <Notice>The previous session could not be checked. You can retry sign-in securely.</Notice> : null}
              {limited ? <Notice>Too many sign-in attempts. Please wait up to 15 minutes before trying again.</Notice> : providerLimited ? <Notice>The authentication service is limiting requests. Please wait before trying again.</Notice> : loginUnavailable ? <Notice>Sign-in is temporarily unavailable. Please try again later.</Notice> : sessionFailed ? <Notice>Sign-in could not establish a browser session. Make sure cookies are enabled and open the same website address before trying again.</Notice> : expired ? <Notice>Your session has expired. Sign in again to continue.</Notice> : formFailed ? <Notice>Unable to read the sign-in form. Re-enter your email and password and try again.</Notice> : failed ? <Notice>Unable to sign in. Check your credentials and try again.</Notice> : null}
                            <div className="grid gap-2">
                <label htmlFor="admin-email" className="text-sm font-semibold text-navy">Email address</label>
                <input id="admin-email" type="email" name="email" required autoComplete="username" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={254} className="focus-ring min-h-12 w-full rounded-lg border border-line px-4 text-ink" />
              </div>
              <div className="grid gap-2">
                <label htmlFor="admin-password" className="text-sm font-semibold text-navy">Password</label>
                <PasswordInput />
              </div>
              <SubmitButton label="Sign in" pendingLabel="Signing in…" className={primary + " w-full"} />
            </form>
            </>
          )}
          {reference && (!enabled || unavailable || failed || formFailed || sessionFailed || limited || providerLimited || loginUnavailable) && <p className="mt-3 break-all text-xs text-muted">Support reference: {reference}</p>}
          <p className="mt-7 flex items-center gap-2 border-t border-line pt-5 text-xs leading-5 text-muted">
            <LockKeyhole aria-hidden="true" className="h-4 w-4 shrink-0 text-navy" /> Authorized personnel only.
          </p>
        </div>
      </div>
    </section>
  );
}

function SubmissionCard({ record, kind, status, page, jobId, emailStatus }: { record: Submission; kind: Kind | null; status: Status | null; page: number; jobId: string | null; emailStatus?: EmailStatus }) {
  const details = record.details;
  const date = new Date(record.created_at);
  const dateLabel = Number.isFinite(date.getTime()) ? date.toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }) + " WAT" : "Date unavailable";
  const subtitle = record.kind === "application" ? details.position : record.kind === "staff" ? [details.companyName, details.role].filter(Boolean).join(" · ") : details.inquiryType;
  return (
    <article className="min-w-0 rounded-xl border border-line bg-white p-4 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{kindLabels[record.kind]}</p>
          <h3 className="mt-1 text-lg font-black text-navy [overflow-wrap:anywhere]">{details.fullName || "Unnamed contact"}</h3>
          {subtitle ? <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">{subtitle}</p> : null}
        </div>
        <span className={"shrink-0 rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset " + statusStyles[record.status]}>{statusLabels[record.status]}</span>
      </div>
      <p className="mt-3 text-xs text-muted">{dateLabel}</p>
      {(record.kind === "application" || record.kind === "staff") && <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted"><span>Email notification: {emailStatus ? ({pending:"Pending",sending:"Sending / awaiting recovery",retry:"Retry available after cooldown",accepted:"Accepted by email provider",review:"Manual review required"}[emailStatus.state]) : "Not tracked"}</span>{emailStatus && ["pending","sending","retry"].includes(emailStatus.state) && <form action="/api/admin/application-email" method="post"><input type="hidden" name="id" value={record.id}/><input type="hidden" name="kind" value={record.kind}/><SubmitButton label="Retry email" pendingLabel="Checking…" className={secondary}/></form>}</div>}
      <dl className="mt-4 grid min-w-0 gap-3 rounded-lg bg-paper p-3 sm:grid-cols-2">
        {["email", "phone"].map(key => details[key] ? (
          <div key={key} className="min-w-0"><dt className="text-xs font-semibold text-muted">{fieldLabels[key]}</dt><dd className="mt-1 text-sm font-medium text-ink [overflow-wrap:anywhere]">{details[key]}</dd></div>
        ) : null)}
      </dl>
      <details className="group mt-4 rounded-lg border border-line">
        <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg p-3 text-sm font-semibold text-navy [&::-webkit-details-marker]:hidden">
          View submission details <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <dl className="grid gap-4 border-t border-line p-4 sm:grid-cols-2">
          {fieldOrder.filter(key => !["fullName","email","phone"].includes(key) && details[key]).map(key => (
            <div key={key} className={"min-w-0 " + (key === "requirements" || key === "message" ? "sm:col-span-2" : "")}>
              <dt className="text-xs font-semibold text-muted">{fieldLabels[key]}</dt>
              <dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-ink [overflow-wrap:anywhere]">{details[key]}</dd>
            </div>
          ))}
          {record.cv_name ? <div className="min-w-0 sm:col-span-2"><dt className="text-xs font-semibold text-muted">Attached CV</dt><dd className="mt-1 text-sm [overflow-wrap:anywhere]">{record.cv_name}</dd></div> : null}
          {!record.cv_name && !fieldOrder.some(key => !["fullName","email","phone"].includes(key) && details[key]) ? <p className="text-sm text-muted">No additional details.</p> : null}
        </dl>
      </details>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <form action="/api/admin/status" method="post" className="flex min-w-0 flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={record.id} />
          <input type="hidden" name="expectedStatus" value={record.status} />
          <input type="hidden" name="filterJob" value={jobId || ""} />
          <input type="hidden" name="filterKind" value={kind || ""} />
          <input type="hidden" name="filterStatus" value={status || ""} />
          <input type="hidden" name="page" value={page} />
          <div className="grid min-w-0 gap-1">
            <label className="text-xs font-semibold text-muted" htmlFor={"status-" + record.id}>Update status</label>
            <select id={"status-" + record.id} name="status" defaultValue={record.status} className="focus-ring min-h-11 max-w-full rounded-lg border border-line bg-white px-3 text-sm">
              {statuses.map(item => <option key={item} value={item}>{statusLabels[item]}</option>)}
            </select>
          </div>
          <SubmitButton label="Save" pendingLabel="Saving…" className={primary} />
        </form>
        {record.cv_name ? <a href={"/api/admin/cv/" + record.id} className={secondary + " focus-ring inline-flex min-h-11 items-center gap-2"}><Download aria-hidden="true" className="h-4 w-4" />Download CV</a> : null}
      </div>
    </article>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const enabled = configured();
  let authorized = false;
  let unavailable = false;
  try { authorized = enabled && await adminSession(); } catch { unavailable = true; }
  const result = first(searchParams.result);
  const rawRef = first(searchParams.ref);
  const reference = rawRef && uuidPattern.test(rawRef) ? rawRef : undefined;
  // The redirect marker is diagnostic only; it never grants authorization.
  // Strip it after the server has independently verified the browser session.
  if (authorized && result === "signed-in" && reference) redirect("/admin");
  if (!authorized) {
    return <SignIn enabled={enabled} unavailable={unavailable} expired={result === "expired"} failed={first(searchParams.error) === "login"} limited={first(searchParams.error) === "limited"} providerLimited={first(searchParams.error) === "provider-limited"} loginUnavailable={first(searchParams.error) === "unavailable"} formFailed={first(searchParams.error) === "form"} sessionFailed={result === "signed-in" && Boolean(reference)} reference={reference} />;
  }
  const selectedKind = first(searchParams.kind) as Kind;
  const selectedJob = first(searchParams.job);
  const jobId = selectedJob && uuidPattern.test(selectedJob) ? selectedJob.toLowerCase() : null;
  const kind = jobId ? "application" : kinds.includes(selectedKind) ? selectedKind : null;
  const selectedStatus = first(searchParams.status) as Status;
  const status = statuses.includes(selectedStatus) ? selectedStatus : null;
  const n = Number(first(searchParams.page));
  const page = Number.isInteger(n) && n > 0 && n <= 10000 ? n : 0;
  let records: Submission[] = [];
  let total: number | null = null;
  let failed = false;
  try { ({ records, total } = await listSubmissions(kind, page, status, jobId)); } catch { failed = true; }
  const hasNext = page < 10000 && (total !== null ? (page + 1) * 25 < total : records.length > 25);
  records = records.slice(0,25);
  let emailStatuses = new Map<string,EmailStatus>();
  let emailTrackingUnavailable = false;
  try { emailStatuses = await listEmailStatuses(records.filter(record=>record.kind==="application"||record.kind==="staff").map(record=>record.id)); } catch { emailTrackingUnavailable = true; }
  const active = categories.find(item => item.value === kind)?.label || "All submissions";
  const showing = records.length ? "Showing " + (page * 25 + 1) + "–" + (page * 25 + records.length) + (total !== null ? " of " + total.toLocaleString("en-NG") : "") : "No results on this page";
  return (
    <div className="min-h-screen bg-paper">
      <PrivatePageGuard />
      <div className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <Brand />
          <div className="flex flex-wrap items-center gap-3">
            <a href="/" className="focus-ring rounded-lg px-3 py-2 text-sm font-semibold text-muted hover:bg-paper">View website</a>
            <form action="/api/admin/logout" method="post"><SubmitButton label="Sign out" pendingLabel="Signing out…" className={secondary} /></form>
          </div>
        </div>
      </div>
      <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-6 sm:px-8 sm:py-8 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="min-w-0">
          <div className="rounded-xl bg-navy-deep p-4 text-white lg:sticky lg:top-6">
            <p className="mb-4 flex items-center gap-2 px-2 text-xs font-bold uppercase tracking-widest text-gold-light"><LayoutDashboard aria-hidden="true" className="h-4 w-4" /> Workspace</p>
            <nav aria-label="Submission categories" className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-1">
              <a href="/admin/jobs" className="focus-ring flex min-h-11 items-center gap-3 rounded-lg bg-white/10 px-3 py-2 text-sm font-bold text-gold-light hover:bg-white/20"><BriefcaseBusiness aria-hidden="true" className="h-5 w-5 shrink-0" />Manage job posts</a>
              {categories.map(({ value, label, icon: Icon }) => (
                <a key={label} href={adminUrl(value, status)} aria-current={value === kind ? "page" : undefined}
                  className={"focus-ring flex min-h-11 min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition " + (value === kind ? "bg-gold-light text-navy-deep" : "text-white/80 hover:bg-white/10 hover:text-white")}>
                  <Icon aria-hidden="true" className="h-5 w-5 shrink-0" /><span className="min-w-0">{label}</span>
                </a>
              ))}
            </nav>
            <p className="mt-6 hidden border-t border-white/10 px-2 pt-4 text-xs leading-5 text-white/60 lg:block">Private access · WorkBridge staff only</p>
          </div>
        </aside>
        <section className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Private administration</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-navy-deep sm:text-4xl">WorkBridge dashboard</h1>
          <p className="mt-2 text-sm leading-6 text-muted">Review and manage incoming submissions.</p>
          <div className="mt-6 rounded-xl border border-line bg-white p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0"><p className="text-sm font-medium text-muted">Matching submissions</p>{jobId && <p className="mt-2 text-xs text-muted">Filtered by vacancy · <a href="/admin/jobs" className="font-bold underline">All vacancies</a> · <a href={adminUrl("application",status)} className="font-bold underline">Clear vacancy filter</a></p>}<p className="mt-2 text-3xl font-black tabular-nums text-navy">{failed || total === null ? "—" : total.toLocaleString("en-NG")}</p><p className="mt-1 text-xs text-muted">{active}{status ? " · " + statusLabels[status] : ""}</p></div>
              <a href={adminUrl(kind,status,page,jobId)} className={secondary + " focus-ring"}>Refresh</a>
            </div>
            <nav aria-label="Filter by status" className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
              {([null,...statuses] as (Status | null)[]).map(item => (
                <a key={item || "all"} href={adminUrl(kind,item,0,jobId)} aria-current={status === item ? "page" : undefined} className={"focus-ring rounded-lg px-3 py-2 text-sm font-semibold transition " + (status === item ? "bg-navy text-white" : "bg-paper text-navy hover:bg-navy-soft")}>{item ? statusLabels[item] : "All statuses"}</a>
              ))}
            </nav>
          </div>
          <div className="mt-5 grid gap-3">
            {result === "saved" ? <Notice success>Status updated successfully.</Notice> : result === "conflict" ? <Notice>This record changed or was removed. Review the latest information before trying again.</Notice> : result === "error" || first(searchParams.error) === "update" ? <Notice>The change could not be saved. Please try again.</Notice> : null}
            {result === "email-accepted" ? <Notice success>Email accepted by the provider. Inbox delivery is not guaranteed.</Notice> : result === "email-pending" ? <Notice>Email remains pending. Check provider configuration or retry after the cooldown.</Notice> : result === "email-busy" ? <Notice>Email is already being processed or waiting for its cooldown.</Notice> : result === "email-review" ? <Notice>Email needs manual review. Check the provider before sending again.</Notice> : result === "email-error" || result === "email-missing" ? <Notice>Email notification could not be processed.</Notice> : null}
            {emailTrackingUnavailable && <Notice>Email tracking is unavailable. Saved submissions remain accessible.</Notice>}
            {failed ? <Notice>Submissions could not be loaded. <a href={adminUrl(kind,status,page,jobId)} className="font-bold underline">Try again</a>.</Notice> : null}
          </div>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-xl font-black text-navy">{active}</h2>
            {!failed ? <p className="text-xs text-muted">{showing}</p> : null}
          </div>
          {!failed && (records.length ? (
            <div className="mt-4 grid gap-4">{records.map(record => <SubmissionCard key={record.id} record={record} kind={kind} status={status} page={page} jobId={jobId} emailStatus={emailStatuses.get(record.id)} />)}</div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-line bg-white p-8 text-center sm:p-12">
              <Inbox aria-hidden="true" className="mx-auto h-10 w-10 text-muted" />
              <h3 className="mt-4 text-lg font-bold text-navy">{page > 0 ? "No more submissions on this page" : "No matching submissions"}</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">{page > 0 ? "Return to an earlier page to see the available records." : "Incoming submissions will appear here when they match the selected filters."}</p>
              {(kind || status || page > 0) ? <a href={adminUrl(null,null)} className={secondary + " focus-ring mt-5 inline-block"}>Clear filters</a> : null}
            </div>
          ))}
          {!failed && (page > 0 || hasNext) ? (
            <nav aria-label="Submission pages" className="mt-6 flex flex-wrap items-center justify-between gap-3">
              {page > 0 ? <a href={adminUrl(kind,status,page-1,jobId)} className={secondary + " focus-ring inline-flex items-center gap-2"}><ArrowLeft aria-hidden="true" size={16} /> Previous</a> : <span />}
              <span className="text-sm text-muted">Page {page + 1}</span>
              {hasNext ? <a href={adminUrl(kind,status,page+1,jobId)} className={secondary + " focus-ring inline-flex items-center gap-2"}>Next <ArrowRight aria-hidden="true" size={16} /></a> : <span />}
            </nav>
          ) : null}
        </section>
      </div>
    </div>
  );
}
