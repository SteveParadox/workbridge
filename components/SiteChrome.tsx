"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export function SiteChrome({ before, after, children }: { before: ReactNode; after: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const admin = pathname === "/admin" || pathname?.startsWith("/admin/");
  return (
    <>
      {!admin && before}
      <main>{children}</main>
      {!admin && after}
    </>
  );
}
