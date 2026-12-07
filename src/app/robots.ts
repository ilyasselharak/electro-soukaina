import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/convex-server";
import { resolveBaseUrl } from "@/lib/seo";
import { isLocalOrigin } from "@/lib/site";

export const revalidate = 3600;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const settings = await getSettings({});
  const base = resolveBaseUrl(settings.seo.canonicalBase);
  // Cart, checkout and account pages are noindex: they must stay crawlable for Google to see it.
  const disallow = ["/admin", "/api/", ...(settings.robotsExtra ?? [])];
  return {
    // A local address only exists in development: production always resolves to the live host.
    rules: settings.seo.robotsIndex && !isLocalOrigin(base)
      ? [{ userAgent: "*", allow: "/", disallow }]
      : [{ userAgent: "*", disallow: "/" }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
