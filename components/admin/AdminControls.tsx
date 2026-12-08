"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";

export function SubmitButton({ label, pendingLabel, className }: { label: string; pendingLabel: string; className: string }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const form = buttonRef.current?.form;
    if (!form) return;
    let busy = false;
    const onSubmit = (event: SubmitEvent) => {
      if (busy) { event.preventDefault(); return; }
      busy = true;
      setPending(true);
    };
    const reset = () => { busy = false; setPending(false); };
    form.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", reset);
    return () => {
      form.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", reset);
    };
  }, []);
  return (
    <button ref={buttonRef} type="submit" disabled={pending} aria-disabled={pending} className={className + " focus-ring inline-flex min-h-11 items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"}>
      {pending && <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
      {pending ? pendingLabel : label}
    </button>
  );
}

export function PasswordInput() {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input id="admin-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={256} className="focus-ring min-h-12 w-full rounded-lg border border-line px-4 pr-14 text-ink" />
      <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} className="focus-ring absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-lg text-muted">
        {visible ? <EyeOff aria-hidden="true" size={19} /> : <Eye aria-hidden="true" size={19} />}
      </button>
    </div>
  );
}

export function PrivatePageGuard() {
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  return null;
}
