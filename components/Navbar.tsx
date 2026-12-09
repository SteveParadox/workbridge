"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { company, navItems } from "@/lib/content";
import { ButtonLink } from "@/components/ButtonLink";

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const desktop = window.matchMedia("(min-width: 1280px)");
    const onResize = () => { if (desktop.matches) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    desktop.addEventListener("change", onResize);
    window.addEventListener("keydown", onKey);
    onResize();
    return () => {
      document.body.style.overflow = previousOverflow;
      desktop.removeEventListener("change", onResize);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-50 bg-white/96 backdrop-blur transition ${
        scrolled ? "border-b border-line shadow-sm" : "border-b border-transparent"
      }`}
    >
      <nav
        className="container-x flex h-[var(--header-height)] items-center justify-between gap-3"
        aria-label="Primary navigation"
      >
        <Link href="/" onClick={() => setOpen(false)} className="focus-ring flex min-w-0 items-center gap-2 rounded-md sm:gap-3">
          <Image
            src="/logo.jpg"
            alt={`${company.brandTop} logo`}
            width={48}
            height={48}
            className="h-11 w-11 shrink-0 rounded-md object-cover"
            priority
          />
          <span className="min-w-0 max-w-[240px] leading-tight">
            <span className="block text-sm font-black tracking-[0.12em] text-navy">
              {company.brandTop}
            </span>
            <span className="block text-[10px] font-semibold tracking-wide text-muted">
              {company.brandBottom}
            </span>
          </span>
        </Link>

        <div className="hidden items-center gap-4 xl:flex">
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="focus-ring rounded-sm text-sm font-semibold text-ink/78 transition hover:text-navy"
            >
              {item.label}
            </Link>
          ))}
        </div>

        <div className="hidden xl:block">
          <ButtonLink href="/request-staff">Request Staff</ButtonLink>
        </div>

        <button
          type="button"
          className="focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-line text-navy xl:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </nav>

      <div id="mobile-navigation" hidden={!open} className="xl:hidden">
        <div className="absolute left-0 right-0 top-[var(--header-height)] max-h-[calc(100dvh-var(--header-height))] overflow-y-auto border-y border-line bg-white shadow-lift">
          <div className="container-x py-5">
            <div className="grid gap-1">
              {navItems.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="focus-ring rounded-md px-3 py-3 text-base font-semibold text-navy transition hover:bg-navy/5"
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <ButtonLink href="/request-staff" className="mt-4 w-full" onClick={() => setOpen(false)}>
              Request Staff
            </ButtonLink>
          </div>
        </div>
      </div>
    </header>
  );
}
