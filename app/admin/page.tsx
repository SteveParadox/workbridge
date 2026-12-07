import type { Metadata } from "next";
import Link from "next/link";
import { adminSession, configured, kinds, statuses, listSubmissions, type Kind, type Submission } from "@/lib/admin-store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Administration",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } }
};
const labels: Record<Kind, string> = {
  application: "Job applications", staff: "Staff requests", inquiry: "Inquiries"
};
const fieldLabels: Record<string,string> = {
  fullName: "Name", email: "Email", phone: "Phone", position: "Position",
  companyName: "Company", location: "Location", role: "Role", count: "Staff count",
  startDate: "Start date", requirements: "Requirements", inquiryType: "Inquiry type", message: "Message"
};

export default async function AdminPage({ searchParams }: { searchParams: { kind?: string; page?: string; error?: string } }) {
  const enabled = configured();
  let authorized = false;
  try { authorized = enabled && await adminSession(); } catch { /* Fail closed. */ }
  if (!authorized) {
    return (
      <section className="section-y bg-paper">
        <div className="container-x">
          <div className="mx-auto max-w-md rounded-md border border-line bg-white p-8 shadow-soft">
            <p className="eyebrow">WorkBridge</p>
            <h1 className="mt-3 text-3xl font-black text-navy">Administrator sign in</h1>
            {!enabled ? <p className="mt-4 text-muted">Administration is currently unavailable.</p> : (
              <form action="/api/admin/session" method="post" className="mt-6 grid gap-4">
                {searchParams.error ? <p role="alert" className="text-sm text-red-700">Unable to sign in. Check your credentials and try again.</p> : null}
                <label className="grid gap-2 text-sm font-semibold">Email
                  <input type="email" name="email" required autoComplete="username" maxLength={254} className="focus-ring rounded-md border border-line p-3" />
                </label>
                <label className="grid gap-2 text-sm font-semibold">Password
                  <input type="password" name="password" required autoComplete="current-password" maxLength={256} className="focus-ring rounded-md border border-line p-3" />
                </label>
                <button className="rounded-md bg-navy p-3 font-bold text-white">Sign in</button>
              </form>
            )}
          </div>
        </div>
      </section>
    );
  }
  const kind = kinds.includes(searchParams.kind as Kind) ? searchParams.kind as Kind : null;
  const n = Number(searchParams.page);
  const page = Number.isInteger(n) && n > 0 && n <= 10000 ? n : 0;
  let records: Submission[] = [];
  let failed = false;
  try { records = await listSubmissions(kind, page); } catch { failed = true; }
  const next = records.length > 25;
  const href = (p: number) => "/admin?" + new URLSearchParams({ ...(kind ? { kind } : {}), page: String(p) });
  return (
    <section className="section-y bg-paper">
      <div className="container-x">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="eyebrow">Private administration</p>
            <h1 className="mt-3 text-3xl font-black text-navy sm:text-4xl">WorkBridge dashboard</h1>
            <p className="mt-2 text-muted">Manage incoming applications, staffing requests and inquiries.</p>
          </div>
          <form action="/api/admin/logout" method="post">
            <button className="rounded-md border border-line bg-white px-4 py-2 font-semibold">Sign out</button>
          </form>
        </div>
        <nav aria-label="Submission categories" className="my-7 flex flex-wrap gap-2">
          {([null, ...kinds] as (Kind | null)[]).map((item) => (
            <Link key={item || "all"} href={item ? "/admin?kind=" + item : "/admin"} aria-current={item === kind ? "page" : undefined}
              className={"rounded-md px-4 py-2 text-sm font-bold " + (kind === item ? "bg-navy text-white" : "border border-line bg-white text-navy")}>
              {item ? labels[item] : "All submissions"}
            </Link>
          ))}
        </nav>
        {searchParams.error ? <p role="alert" className="mb-4 text-red-700">The requested change could not be completed.</p> : null}
        {failed ? <p role="alert" className="rounded-md bg-white p-6 text-red-700">Submissions could not be loaded. Please try again.</p> : records.length === 0 ? (
          <p className="rounded-md border border-line bg-white p-6 text-muted">No submissions found.</p>
        ) : (
          <div className="grid gap-4">
            {records.slice(0,25).map((record) => (
              <article key={record.id} className="min-w-0 rounded-md border border-line bg-white p-5 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-muted">{labels[record.kind]}</p>
                    <h2 className="mt-1 break-words text-xl font-black text-navy">{record.details.fullName}</h2>
                    <p className="mt-1 text-sm text-muted">{new Date(record.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })} WAT</p>
                  </div>
                  <span className="rounded-full bg-paper px-3 py-1 text-sm font-semibold capitalize">{record.status}</span>
                </div>
                <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                  {Object.entries(record.details).map(([key,value]) => value ? (
                    <div key={key} className="min-w-0">
                      <dt className="text-xs font-bold uppercase text-muted">{fieldLabels[key] || key}</dt>
                      <dd className="mt-1 whitespace-pre-wrap break-words text-sm">{value}</dd>
                    </div>
                  ) : null)}
                </dl>
                <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-line pt-4">
                  {record.cv_name ? <a href={"/api/admin/cv/" + record.id} className="font-bold text-navy underline">Download CV</a> : null}
                  <form action="/api/admin/status" method="post" className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={record.id} />
                    <label className="text-sm font-semibold" htmlFor={"status-" + record.id}>Status</label>
                    <select id={"status-" + record.id} name="status" defaultValue={record.status} className="rounded-md border border-line p-2 capitalize">
                      {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                    <button className="rounded-md bg-navy px-3 py-2 text-sm font-bold text-white">Save</button>
                  </form>
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="mt-6 flex gap-4 text-sm font-bold text-navy">
          {page > 0 ? <Link href={href(page - 1)}>Previous page</Link> : null}
          {next ? <Link href={href(page + 1)}>Next page</Link> : null}
        </div>
      </div>
    </section>
  );
}
