"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Save, Send, XCircle } from "lucide-react";
import { JobRequirements } from "@/components/JobRequirements";
import { jobTypes, lagosToday, type Job, type JobInput, type JobState } from "@/lib/job-types";

const blank: JobInput = { title: "", employer: "", location: "", employment_type: "Full-time", salary: "", description: "", requirements: "", deadline: "" };
const fieldClass = "focus-ring min-h-12 min-w-0 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink";
export function JobEditor({ job }: { job: Job | null }) {
  const [values, setValues] = useState<JobInput>(job ? {
    title: job.title, employer: job.employer, location: job.location, employment_type: job.employment_type,
    salary: job.salary, description: job.description, requirements: job.requirements, deadline: job.deadline || ""
  } : blank);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [preview,setPreview] = useState(false);
  const locked = useRef(false);
  const operation = useRef<{ id: string; payload: string } | null>(null);
  const [dirty,setDirty] = useState(false);
  const navigatingAfterSave = useRef(false);
  const [recovery,setRecovery] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { if (navigatingAfterSave.current) return; event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload",warn);
    return () => window.removeEventListener("beforeunload",warn);
  },[dirty]);
  function set<K extends keyof JobInput>(key: K, value: JobInput[K]) { setValues(v => ({ ...v, [key]: value })); setError(""); setDirty(true); }
  async function save(status: JobState) {
    if (locked.current) return;
    setError("");
    if (!values.title.trim()) { setError("Enter a job title."); return; }
    if (status === "published" && (!values.location.trim() || !values.description.trim() || (values.deadline && values.deadline < lagosToday()))) {
      setError("Enter a location and description, and choose a current or future deadline before publishing."); return;
    }
    locked.current = true; setBusy(true);
    try {
      const payload = JSON.stringify({ ...values, id: job?.id || null, version: job?.version || null, status });
      if (!operation.current || (job && operation.current.payload !== payload)) operation.current = { id: crypto.randomUUID(), payload };
      const op = operation.current.id;
      const response = await fetch("/api/admin/jobs", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...JSON.parse(payload), operation: op }) });
      const result = await response.json().catch(() => ({}));
      if (response.status === 409) setRecovery(job?.id || op);
      if (!response.ok || typeof result.id !== "string") throw new Error(result.message || "Unable to save. Please try again.");
      navigatingAfterSave.current = true;
      setDirty(false);
      window.location.assign("/admin/jobs?result=" + (status === "published" ? "published" : status === "closed" ? "closed" : "draft"));
      return;
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save. Please try again."); locked.current = false; setBusy(false); }
  }
  function input(key: "title"|"employer"|"location"|"salary"|"deadline", label: string, placeholder: string, max: number) {
    return <label className="grid min-w-0 gap-2 text-sm font-semibold text-navy">{label}
      <input className={fieldClass} value={values[key]} onChange={e => set(key,e.target.value)} placeholder={placeholder}
        type={key === "deadline" ? "date" : "text"} maxLength={key === "deadline" ? undefined : max} disabled={busy} />
    </label>;
  }
  return <div className="grid min-w-0 gap-5">
    <form onSubmit={e => { e.preventDefault(); }} className="grid gap-5 rounded-xl border border-line bg-white p-4 shadow-soft sm:p-7">
      <div><h2 className="text-xl font-black text-navy">Job details</h2><p className="mt-1 text-sm text-muted">Only the title is needed for a draft. Location and description are required to publish.</p></div>
      <fieldset disabled={busy} className="grid min-w-0 gap-5">
        {input("title","Job title *","e.g. Front Desk Officer",150)}
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          {input("employer","Employer (optional)","Leave blank for WorkBridge",150)}
          {input("location","Location *","e.g. Port Harcourt, Rivers State",150)}
          <label className="grid gap-2 text-sm font-semibold text-navy">Employment type
            <select className={fieldClass} value={values.employment_type} onChange={e => set("employment_type",e.target.value as JobInput["employment_type"])}>
              {jobTypes.map(t => <option key={t}>{t}</option>)}
            </select>
          </label>
          {input("salary","Salary (optional)","e.g. ₦150,000 – ₦200,000 monthly",120)}
          {input("deadline","Application deadline (optional)","",10)}
        </div>
        <p className="-mt-2 text-xs text-muted">Vacancies remain open through their deadline in Nigerian local time.</p>
        <label className="grid gap-2 text-sm font-semibold text-navy">Job description *
          <textarea rows={7} className={fieldClass + " resize-y"} maxLength={8000} value={values.description} onChange={e => set("description",e.target.value)} placeholder="Describe the role, responsibilities and working conditions." />
          <span className="text-right text-xs font-normal text-muted">{values.description.length}/8000</span>
        </label>
        <label className="grid gap-2 text-sm font-semibold text-navy">Requirements (optional)
          <textarea rows={5} className={fieldClass + " resize-y"} maxLength={5000} value={values.requirements} onChange={e => set("requirements",e.target.value)} placeholder="Enter one qualification, skill or requirement per line." />
          <span className="text-xs font-normal text-muted">Each non-empty line appears as a bullet point on the public job page.</span>
        </label>
      </fieldset>
      {error && <div role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-900">{error}{recovery && <a href={"/admin/jobs?edit="+recovery} className="mt-2 block font-bold underline">Open the saved version</a>}</div>}
      <div className="flex flex-wrap gap-2 border-t border-line pt-5">
        <button type="button" disabled={busy} onClick={() => setPreview(p => !p)} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg border border-line px-4 text-sm font-bold text-navy"><Eye size={16} aria-hidden="true" />{preview ? "Hide preview" : "Preview"}</button>
        <button type="button" disabled={busy} onClick={() => save("draft")} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg border border-line px-4 text-sm font-bold text-navy disabled:opacity-50"><Save size={16} aria-hidden="true" />Save as draft</button>
        {job && job.status !== "closed" && <button type="button" disabled={busy} onClick={() => { if (window.confirm("Close this vacancy and stop accepting applications?")) void save("closed"); }} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg border border-line px-4 text-sm font-bold text-red-700 disabled:opacity-50"><XCircle size={16} aria-hidden="true" />Close vacancy</button>}
        <button type="button" disabled={busy} onClick={() => save("published")} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg bg-navy px-5 text-sm font-bold text-white disabled:opacity-50"><Send size={16} aria-hidden="true" />{busy ? "Saving…" : job?.status === "published" ? "Update published job" : "Publish job"}</button>
      </div>
      {job?.status === "published" && <p className="text-xs text-muted">Saving as draft removes this job from public listings. Closing also stops applications.</p>}
    </form>
    {preview && <section className="min-w-0 rounded-xl border border-gold bg-white p-5 sm:p-7" aria-label="Job preview">
      <p className="text-xs font-bold uppercase tracking-widest text-muted">Preview · not published by this action</p>
      <h2 className="mt-3 text-2xl font-black text-navy [overflow-wrap:anywhere]">{values.title || "Job title"}</h2>
      <p className="mt-2 text-sm text-muted [overflow-wrap:anywhere]">{[values.employer || "WorkBridge", values.location, values.employment_type, values.salary].filter(Boolean).join(" · ")}</p>
      {values.deadline && <p className="mt-2 text-sm text-muted">Deadline: {values.deadline}</p>}
      <h3 className="mt-6 font-bold text-navy">About the role</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-7 [overflow-wrap:anywhere]">{values.description || "Description will appear here."}</p>
      <JobRequirements text={values.requirements} preview />
    </section>}
  </div>;
}
