import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/convex-server";
import { SITE_IS_LOCAL, SITE_URL } from "@/lib/site";

export const revalidate = 3600;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const settings = await getSettings({});
  const base = (settings.seo.canonicalBase || SITE_URL).replace(/\/$/, "");
  // Cart, checkout and account pages are noindex: they must stay crawlable for Google to see it.
  const disallow = ["/admin", "/api/", ...(settings.robotsExtra ?? [])];
  return {
    rules: settings.seo.robotsIndex && !(SITE_IS_LOCAL && !settings.seo.canonicalBase)
      ? [{ userAgent: "*", allow: "/", disallow }]
      : [{ userAgent: "*", disallow: "/" }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
