import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowLeft, MapPin, BriefcaseBusiness } from "lucide-react";
import { findJob } from "@/lib/jobs-store";
import { jobPath, type Job } from "@/lib/job-types";
import { siteOrigin } from "@/lib/seo";
import { JobApplicationForm } from "@/components/JobApplicationForm";

export const dynamic = "force-dynamic";
const load = cache(async (id: string) => {
  try { return { job: await findJob(id,true), failed: false }; } catch { return { job: null, failed: true }; }
});
export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const { job } = await load(params.id);
  if (!job) return { title: "Vacancy unavailable", robots: { index: false, follow: false } };
  return { title: job.title + " | Jobs", description: job.description.slice(0,160), alternates: { canonical: new URL(jobPath(job.id),siteOrigin).href } };
}
export default async function JobPage({ params }: { params: { id: string } }) {
  const { job, failed } = await load(params.id);
  if (failed) return <section className="section-y bg-paper"><div className="container-x"><h1 className="text-3xl font-black text-navy">Vacancy temporarily unavailable</h1><p className="mt-4 text-muted">Please try again later or browse <a href="/jobs" className="font-bold underline">available jobs</a>.</p></div></section>;
  if (!job) notFound();
  const vacancy: Job = job;
  return <section className="section-y bg-paper"><div className="container-x">
    <a href="/jobs" className="focus-ring inline-flex items-center gap-2 rounded-lg text-sm font-bold text-navy"><ArrowLeft size={16} aria-hidden="true"/>All vacancies</a>
    <div className="mt-6 min-w-0 rounded-2xl bg-navy-deep p-6 text-white sm:p-10">
      <p className="text-sm font-bold text-gold-light [overflow-wrap:anywhere]">{vacancy.employer || "WorkBridge"}</p>
      <h1 className="mt-3 text-3xl font-black sm:text-5xl [overflow-wrap:anywhere]">{vacancy.title}</h1>
      <div className="mt-5 flex flex-wrap gap-4 text-sm text-white/85"><span className="inline-flex items-center gap-2"><BriefcaseBusiness size={16} aria-hidden="true"/>{vacancy.employment_type}</span><span className="inline-flex min-w-0 items-center gap-2"><MapPin size={16} className="shrink-0" aria-hidden="true"/><span className="[overflow-wrap:anywhere]">{vacancy.location}</span></span></div>
      {vacancy.salary && <p className="mt-4 font-bold text-gold-light [overflow-wrap:anywhere]">{vacancy.salary}</p>}
      {vacancy.deadline && <p className="mt-3 text-sm text-white/80">Application deadline: {vacancy.deadline} (WAT)</p>}
      <a href="#apply" className="focus-ring mt-6 inline-block rounded-lg bg-gold-light px-5 py-3 text-sm font-bold text-navy">Apply now</a>
    </div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <article className="min-w-0 rounded-xl border border-line bg-white p-6 sm:p-8">
        <h2 className="text-xl font-black text-navy">About the role</h2><p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-ink [overflow-wrap:anywhere]">{vacancy.description}</p>
        {vacancy.requirements && <><h2 className="mt-8 text-xl font-black text-navy">Requirements</h2><p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-ink [overflow-wrap:anywhere]">{vacancy.requirements}</p></>}
      </article>
      <div id="apply" className="min-w-0 scroll-mt-24 rounded-xl border border-line bg-white p-5 shadow-soft sm:p-8">
        <h2 className="mb-5 text-xl font-black text-navy">Apply for this vacancy</h2>
        <JobApplicationForm key={vacancy.id + ":" + vacancy.version} job={{ id: vacancy.id, title: vacancy.title, version: vacancy.version }} />
      </div>
    </div>
  </div></section>;
}
