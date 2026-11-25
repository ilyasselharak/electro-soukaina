import type { MetadataRoute } from "next";
import { getSettings, getContentSitemap, getSitemapEntries } from "@/lib/convex-server";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

const STATIC_PATHS: { path: string; priority: number; freq: "daily" | "weekly" | "monthly" | "yearly"; page?: string }[] = [
  { path: "", priority: 1, freq: "daily" as const },
  { path: "/products", priority: 0.8, freq: "daily" as const },
  { path: "/offers", priority: 0.8, freq: "daily" as const },
  { path: "/brands", priority: 0.5, freq: "weekly" as const },
  { path: "/contact", priority: 0.4, freq: "monthly" as const },
  { path: "/about", priority: 0.3, freq: "yearly" as const, page: "about" },
  { path: "/faq", priority: 0.4, freq: "monthly" as const, page: "faq" },
  { path: "/delivery-policy", priority: 0.3, freq: "yearly" as const, page: "delivery" },
  { path: "/returns-policy", priority: 0.3, freq: "yearly" as const, page: "returns" },
  { path: "/privacy-policy", priority: 0.2, freq: "yearly" as const, page: "privacy" },
  { path: "/terms", priority: 0.2, freq: "yearly" as const, page: "terms" },
  { path: "/track-order", priority: 0.3, freq: "yearly" as const },
];

/** Dynamic multilingual sitemap with hreflang alternates for every URL. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [settings, entries, content] = await Promise.all([getSettings({}), getSitemapEntries({}), getContentSitemap({})]);
  const written = new Set(content.pages.map((p) => p.slug));
  const base = (settings.seo.canonicalBase || SITE_URL).replace(/\/$/, "");
  const both = (path: string, extra: Omit<MetadataRoute.Sitemap[number], "url" | "alternates">) =>
    (["fr", "ar"] as const).map((locale) => ({
      url: `${base}/${locale}${path}`,
      alternates: { languages: { "fr-MA": `${base}/fr${path}`, "ar-MA": `${base}/ar${path}`, "x-default": `${base}/fr${path}` } },
      ...extra,
    }));

  const pages = content.pages.filter((p) => !["about", "faq", "delivery", "returns", "privacy", "terms"].includes(p.slug));
  return [
    ...pages.flatMap((p) => both(`/p/${p.slug}`, { lastModified: new Date(p.updatedAt), priority: 0.4 })),
    ...(content.posts.length ? both("/blog", { priority: 0.5 }) : []),
    ...content.posts.flatMap((p) => both(`/blog/${p.slug}`, { lastModified: new Date(p.updatedAt), priority: 0.5 })),
    ...STATIC_PATHS.filter((s) => !s.page || written.has(s.page)).flatMap((s) => both(s.path, { changeFrequency: s.freq, priority: s.priority })),
    ...entries.categories.flatMap((c) =>
      both(`/category/${c.slug}`, { lastModified: new Date(c.updatedAt), changeFrequency: "daily", priority: 0.8 }),
    ),
    ...entries.brands.flatMap((b) =>
      both(`/brand/${b.slug}`, { lastModified: new Date(b.updatedAt), changeFrequency: "weekly", priority: 0.5 }),
    ),
    ...entries.products.flatMap((p): MetadataRoute.Sitemap => {
      const extra = { lastModified: new Date(p.updatedAt), changeFrequency: "weekly" as const, priority: 0.7, images: p.image ? [p.image] : undefined };
      // Without an Arabic text, only the French page is listed (the Arabic one is noindex).
      return p.translated ? both(`/product/${p.slug}`, extra) : [{ url: `${base}/fr/product/${p.slug}`, ...extra }];
    }),
  ];
}
