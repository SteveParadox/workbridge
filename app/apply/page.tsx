import type { Metadata } from "next";
import { canonicalUrl } from "@/lib/seo";
import { JobApplicationForm } from "@/components/JobApplicationForm";
import { SectionHeading } from "@/components/SectionHeading";

export const metadata: Metadata = {
  alternates: { canonical: canonicalUrl("/apply") },
  title: "Apply for Jobs",
  description:
    "Apply through WorkBridge Consulting and Staffing NG Solutions Enterprise for future staffing opportunities in Nigeria."
};

export default function ApplyPage() {
  return (
    <>
      <section className="bg-paper py-14 sm:py-18">
        <div className="container-x">
          <SectionHeading
            eyebrow="For Job Seekers"
            title="Looking for Your Next Opportunity?"
            text="Apply through WorkBridge Consulting and Staffing NG Solutions Enterprise."
          />
        </div>
      </section>

      <section className="section-y bg-white">
        <div className="container-x grid min-w-0 grid-cols-1 gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <a href="/jobs" className="focus-ring mb-5 inline-block rounded-lg bg-navy px-5 py-3 text-sm font-bold text-white">Browse available jobs</a>
            <div className="rounded-md border border-line bg-paper p-6">
              <h2 className="text-xl font-black text-navy-deep">
                What to prepare
              </h2>
              <div className="mt-5 grid gap-4 text-sm leading-6 text-muted">
                <p>Your current phone number and email address.</p>
                <p>The position you are applying for.</p>
                <p>A CV in PDF, DOC, or DOCX format.</p>
              </div>
            </div>
          </div>
          <div className="min-w-0 rounded-md border border-line bg-white p-5 shadow-soft sm:p-8">
            <JobApplicationForm />
          </div>
        </div>
      </section>
    </>
  );
}
