import Link from "next/link";
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, Home, MessageCircle, Users } from "lucide-react";
import { ButtonLink } from "@/components/ButtonLink";

const destinations = [
  { title: "Explore our services", description: "Discover staffing solutions for your business.", href: "/services", icon: Users },
  { title: "Request staff", description: "Find the right people for your team.", href: "/request-staff", icon: BriefcaseBusiness },
  { title: "Apply for jobs", description: "Take the next step in your career.", href: "/apply", icon: ArrowUpRight }
];

export default function NotFound() {
  return (
    <section className="relative isolate overflow-hidden bg-paper">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgba(201,162,39,0.10),transparent_45%)]" />
      <div className="container-x py-12 sm:py-16 lg:py-20">
        <div className="grid overflow-hidden rounded-2xl border border-line bg-white shadow-lift lg:grid-cols-[1fr_0.9fr]">
          <div className="flex flex-col justify-center px-6 py-10 sm:px-12 sm:py-16 lg:px-14">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-navy">
              <span className="h-2 w-2 rounded-full bg-gold" aria-hidden="true" />
              Error 404 / Page not found
            </p>
            <h1 className="mt-6 max-w-xl text-4xl font-black leading-[1.08] tracking-tight text-navy-deep sm:text-5xl lg:text-6xl">
              A little off course.
              <span className="mt-2 block text-navy-mid">Let’s reconnect.</span>
            </h1>
            <p className="mt-6 max-w-lg text-base leading-8 text-muted sm:text-lg">
              The page you’re looking for may have moved or no longer exists.
              But the right people, opportunities and staffing solutions are still within reach.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <ButtonLink href="/" icon={Home}>Back to Home</ButtonLink>
              <ButtonLink href="/contact" variant="secondary" icon={MessageCircle}>Contact Us</ButtonLink>
            </div>
            <p className="mt-7 flex items-center gap-2 text-xs font-semibold text-muted">
              <span className="h-px w-6 bg-gold" aria-hidden="true" />
              Connecting businesses with reliable people.
            </p>
          </div>
          <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden bg-navy-deep p-6 sm:min-h-[340px] lg:min-h-[470px]">
            <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,#123B67_0%,transparent_70%)]" />
            <div aria-hidden="true" className="absolute inset-0 opacity-[0.08] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:32px_32px]" />
            <svg aria-hidden="true" viewBox="0 0 480 360" fill="none" className="relative w-full max-w-[450px]">
              <circle cx="240" cy="177" r="151" stroke="#E5D18A" strokeOpacity=".18" />
              <circle cx="240" cy="177" r="124" stroke="#E5D18A" strokeOpacity=".22" strokeDasharray="3 9" />
              <path d="M44 252H436" stroke="#E5D18A" strokeOpacity=".24" />
              <path d="M36 264H444" stroke="#E5D18A" strokeOpacity=".12" />
              <path d="M83 248V153M397 248V153" stroke="#E5D18A" strokeWidth="6" strokeLinecap="round" />
              <path d="M83 160Q142 249 222 196M258 196Q338 249 397 160" stroke="#E5D18A" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M83 205H208L218 211M262 211L272 205H397" stroke="#E5D18A" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M45 205H83M397 205H435" stroke="#E5D18A" strokeWidth="7" strokeLinecap="round" />
              <path d="M113 193V205M141 211V226M171 216V226M309 216V226M339 211V226M367 193V205" stroke="#E5D18A" strokeOpacity=".5" strokeWidth="2" />
              <text x="240" y="145" textAnchor="middle" fill="#FFFFFF" fontSize="108" fontWeight="800" letterSpacing="-8" fontFamily="inherit">404</text>
              <circle cx="240" cy="211" r="12" fill="#07162A" stroke="#C9A227" strokeWidth="2" strokeDasharray="3 4" />
              <path d="M235 211H245M240 206V216" stroke="#E5D18A" strokeWidth="2" strokeLinecap="round" />
              <circle cx="83" cy="153" r="5" fill="#E5D18A" />
              <circle cx="397" cy="153" r="5" fill="#E5D18A" />
              <circle cx="106" cy="76" r="3" fill="#E5D18A" />
              <circle cx="375" cy="90" r="3" fill="#E5D18A" />
              <path d="M240 238V277" stroke="#E5D18A" strokeOpacity=".5" strokeDasharray="3 6" />
              <rect x="154" y="280" width="172" height="34" rx="17" fill="#0B1F3A" stroke="#E5D18A" strokeOpacity=".45" />
              <text x="240" y="302" textAnchor="middle" fontFamily="inherit" fontSize="10" fontWeight="600" letterSpacing="2" fill="#E5D18A">FIND YOUR WAY</text>
            </svg>
          </div>
        </div>
        <div className="mt-10 sm:mt-12">
          <h2 className="text-sm font-bold uppercase tracking-[0.15em] text-navy">Where would you like to go?</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {destinations.map(({ title, description, href, icon: Icon }) => (
              <Link key={href} href={href} className="group focus-ring flex min-w-0 items-start gap-3 rounded-xl border border-line bg-white p-4 transition hover:border-gold hover:shadow-soft sm:p-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-navy-soft text-navy">
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-navy">{title}</span>
                  <span className="mt-1 block text-sm leading-6 text-muted">{description}</span>
                </span>
                <ArrowRight aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-navy transition-transform group-hover:translate-x-1 motion-reduce:transform-none" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
