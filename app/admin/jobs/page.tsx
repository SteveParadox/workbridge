import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowLeft, BriefcaseBusiness, Plus } from "lucide-react";
import { adminSession } from "@/lib/admin-store";
import { listJobs, findJob } from "@/lib/jobs-store";
import { isExpired, jobStates, type Job, type JobState } from "@/lib/job-types";
import { JobEditor } from "@/components/admin/JobEditor";
import { PrivatePageGuard } from "@/components/admin/AdminControls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Manage vacancies", robots: { index: false, follow: false } };
const btn = "focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-sm font-bold text-navy";
export default async function AdminJobs({ searchParams }: { searchParams: Record<string,string|string[]|undefined> }) {
  let allowed = false;
  try { allowed = await adminSession(); } catch { /* Fail closed. */ }
  if (!allowed) redirect("/admin?result=expired");
  const edit = typeof searchParams.edit === "string" ? searchParams.edit : null;
  const state = typeof searchParams.status === "string" && jobStates.includes(searchParams.status as JobState) ? searchParams.status as JobState : undefined;
  const n = typeof searchParams.page === "string" ? Number(searchParams.page) : 0;
  const page = Number.isInteger(n) && n > 0 && n <= 10000 ? n : 0;
  let job: Job | null = null;
  let jobs: Job[] = [];
  let hasNext = false;
  let failed = false;
  try {
    if (edit && edit !== "new") job = await findJob(edit,false);
    else if (!edit) ({ jobs, hasNext } = await listJobs(page,false,state));
  } catch { failed = true; }
  const listUrl = (p: number) => "/admin/jobs?" + new URLSearchParams({ ...(state ? { status: state } : {}), ...(p ? { page: String(p) } : {}) });
  const result = searchParams.result;
  return <section className="min-h-screen bg-paper">
    <PrivatePageGuard />
    <div className="border-b border-line bg-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
      <a href="/admin" className={btn}><ArrowLeft size={16} aria-hidden="true" />Dashboard</a>
      <p className="text-sm font-black tracking-widest text-navy">WORKBRIDGE · JOBS</p>
      <a href="/jobs" className={btn}>View public jobs</a>
    </div></div>
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div><p className="eyebrow">Recruitment workspace</p><h1 className="mt-2 text-3xl font-black text-navy">{edit ? (edit === "new" ? "Create a job post" : "Edit job post") : "Manage vacancies"}</h1>
          <p className="mt-2 text-sm text-muted">{edit ? "Write, preview and publish your vacancy." : "Create and manage job opportunities from one place."}</p></div>
        {edit ? <a href="/admin/jobs" className={btn}>Back to vacancies</a> : <a href="/admin/jobs?edit=new" className="focus-ring inline-flex min-h-12 items-center gap-2 rounded-lg bg-navy px-5 text-sm font-bold text-white"><Plus size={18} aria-hidden="true" />New job post</a>}
      </div>
      {["published","draft","closed"].includes(typeof result === "string" ? result : "") && <p role="status" className="mb-5 rounded-lg bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">{result === "published" ? "Job published successfully." : result === "closed" ? "Vacancy closed." : "Draft saved successfully."}</p>}
      {failed ? <p role="alert" className="rounded-lg border border-line bg-white p-5 text-red-800">Vacancies could not be loaded. Ensure the job database is configured, then try again.</p> :
      edit ? (edit === "new" || job ? <JobEditor key={edit} job={job} /> : <p className="rounded-lg bg-white p-5 text-muted">This job could not be found.</p>) : <>
        <nav aria-label="Filter vacancies" className="mb-5 flex flex-wrap gap-2">{([undefined,...jobStates] as (JobState|undefined)[]).map(s => <a key={s || "all"} href={s ? "/admin/jobs?status="+s : "/admin/jobs"} aria-current={s === state ? "page" : undefined} className={"focus-ring rounded-lg px-4 py-2 text-sm font-bold capitalize " + (s === state ? "bg-navy text-white" : "border border-line bg-white text-navy")}>{s || "All jobs"}</a>)}</nav>
        {jobs.length ? <div className="grid gap-3">{jobs.map(j => {
          const expired = j.status === "published" && isExpired(j.deadline);
          return <article key={j.id} className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-white p-5 shadow-soft">
            <div className="min-w-0 flex-1"><p className="text-lg font-black text-navy [overflow-wrap:anywhere]">{j.title}</p><p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">{[j.location,j.employment_type,j.salary].filter(Boolean).join(" · ")}</p>
              <p className="mt-2 text-xs text-muted">{j.deadline ? "Deadline: " + j.deadline : "No deadline"}</p></div>
            <span className={"rounded-full px-3 py-1 text-xs font-bold capitalize " + (j.status === "published" && !expired ? "bg-emerald-50 text-emerald-800" : "bg-paper text-muted")}>{expired ? "Expired" : j.status}</span>
            <div className="flex flex-wrap gap-2">{j.status === "published" && !expired && <a href={"/jobs/"+j.id} className={btn}>View</a>}<a href={"/admin?kind=application&job="+j.id} className={btn}>Applications</a><a href={"/admin/jobs?edit="+j.id} className={btn}>Edit</a></div>
          </article>;
        })}</div> : <div className="rounded-xl border border-dashed border-line bg-white p-10 text-center"><BriefcaseBusiness className="mx-auto text-muted" size={36} aria-hidden="true" /><h2 className="mt-4 font-bold text-navy">No vacancies found</h2><p className="mt-2 text-sm text-muted">Create a new job post or change the filter.</p></div>}
        {(page > 0 || hasNext) && <nav aria-label="Vacancy pages" className="mt-5 flex items-center justify-between gap-2">{page > 0 ? <a href={listUrl(page-1)} className={btn}>Previous</a> : <span />}<span className="text-sm text-muted">Page {page+1}</span>{hasNext && page < 10000 ? <a href={listUrl(page+1)} className={btn}>Next</a> : <span />}</nav>}
      </>}
    </div>
  </section>;
}
