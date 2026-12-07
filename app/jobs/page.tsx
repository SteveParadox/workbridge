import type { Metadata } from "next";
import { ArrowRight, BriefcaseBusiness, MapPin } from "lucide-react";
import { listJobs } from "@/lib/jobs-store";
import { jobPath, type Job } from "@/lib/job-types";
import { canonicalUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Available Jobs in Nigeria",
  description: "Browse current job vacancies and apply through WorkBridge.",
  alternates: { canonical: canonicalUrl("/jobs") }
};
export default async function JobsPage({ searchParams }: { searchParams: { page?: string } }) {
  const n = Number(searchParams.page);
  const page = Number.isInteger(n) && n > 0 && n <= 10000 ? n : 0;
  let jobs: Job[] = [], hasNext = false, failed = false;
  try { ({ jobs, hasNext } = await listJobs(page,true)); } catch { failed = true; }
  return <>
    <section className="bg-navy-deep py-12 text-white sm:py-16">
      <div className="container-x"><p className="text-sm font-bold uppercase tracking-widest text-gold-light">Careers · WorkBridge</p><h1 className="mt-4 text-4xl font-black sm:text-5xl">Find your next opportunity</h1><p className="mt-4 max-w-2xl text-lg leading-8 text-white/80">Explore available roles and apply directly to opportunities that match your skills.</p></div>
    </section>
    <section className="section-y bg-paper"><div className="container-x">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-black text-navy">Current vacancies</h2><a href="/apply" className="focus-ring rounded-lg border border-line bg-white px-4 py-3 text-sm font-bold text-navy">General application</a></div>
      {failed ? <div role="alert" className="rounded-xl border border-line bg-white p-8 text-muted">We could not load vacancies right now. Please <a href="/jobs" className="font-bold underline">try again</a> or <a href="/contact" className="font-bold underline">contact us</a>.</div> : jobs.length ? <div className="grid gap-4 md:grid-cols-2">{jobs.map(job => <article key={job.id} className="flex min-w-0 flex-col rounded-xl border border-line bg-white p-6 shadow-soft">
        <p className="text-xs font-bold uppercase tracking-wide text-navy-mid">{job.employment_type}</p><h3 className="mt-3 text-xl font-black text-navy [overflow-wrap:anywhere]"><a href={jobPath(job.id)} className="focus-ring hover:underline">{job.title}</a></h3>
        <p className="mt-2 text-sm text-muted [overflow-wrap:anywhere]">{job.employer || "WorkBridge"}</p>
        <p className="mt-3 flex items-start gap-2 text-sm text-muted"><MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0"/><span className="min-w-0 [overflow-wrap:anywhere]">{job.location}</span></p>
        {job.salary && <p className="mt-2 text-sm font-semibold text-navy [overflow-wrap:anywhere]">{job.salary}</p>}
        <p className="mt-4 line-clamp-3 text-sm leading-6 text-muted [overflow-wrap:anywhere]">{job.description}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5"><span className="text-xs text-muted">{job.deadline ? "Apply by " + job.deadline : "Open for applications"}</span><a href={jobPath(job.id)} className="focus-ring inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-3 text-sm font-bold text-white">View &amp; apply <ArrowRight size={16} aria-hidden="true"/></a></div>
      </article>)}</div> : <div className="rounded-xl border border-line bg-white p-10 text-center"><BriefcaseBusiness size={40} className="mx-auto text-muted" aria-hidden="true"/><h3 className="mt-4 text-xl font-bold text-navy">{page ? "No more vacancies on this page" : "No current vacancies"}</h3><p className="mt-2 text-sm text-muted">You can still submit a general application for future opportunities.</p><a href="/apply" className="focus-ring mt-5 inline-block rounded-lg bg-navy px-5 py-3 text-sm font-bold text-white">Submit general application</a></div>}
      {!failed && (page > 0 || hasNext) && <nav aria-label="Job listing pages" className="mt-6 flex items-center justify-between gap-3">{page > 0 ? <a href={"/jobs?page="+(page-1)} className="focus-ring font-bold text-navy">Previous</a> : <span/>}<span className="text-sm text-muted">Page {page+1}</span>{hasNext && page < 10000 ? <a href={"/jobs?page="+(page+1)} className="focus-ring font-bold text-navy">Next</a> : <span/>}</nav>}
    </div></section>
  </>;
}
