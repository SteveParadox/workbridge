import type { MetadataRoute } from "next";
import { canonicalUrl, publicRoutes, siteOrigin } from "@/lib/seo";
import { listPublicJobIds } from "@/lib/jobs-store";
import { jobPath } from "@/lib/job-types";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = publicRoutes.map(route => ({ url: canonicalUrl(route) }));
  try {
    const ids = await listPublicJobIds();
    return [...pages, ...ids.map(id => ({ url: new URL(jobPath(id), siteOrigin).href }))];
  } catch {
    // Retain the main sitemap if vacancy storage is not yet activated.
    return pages;
  }
}
