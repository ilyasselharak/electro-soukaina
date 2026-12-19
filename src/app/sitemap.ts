import type { MetadataRoute } from "next";
import { getCategories, getContentSitemap, getSettings, getSitemapEntries } from "@/lib/convex-server";
import { categoryTreeCounts } from "@/lib/categories";
import { photoUrl } from "@/lib/photos";
import { resolveBaseUrl } from "@/lib/seo";

export const revalidate = 3600;

/**
 * `latest`: which real date the page follows (newest product or brand update).
 * Pages with no such date get no lastModified rather than an invented one.
 * /track-order is a customer form (noindex), so it is not listed.
 */
const STATIC_PATHS: { path: string; priority: number; freq: "daily" | "weekly" | "monthly" | "yearly"; page?: string; latest?: "products" | "brands" }[] = [
  { path: "", priority: 1, freq: "daily" as const, latest: "products" },
  { path: "/products", priority: 0.8, freq: "daily" as const, latest: "products" },
  { path: "/offers", priority: 0.8, freq: "daily" as const },
  { path: "/brands", priority: 0.5, freq: "weekly" as const, latest: "brands" },
  { path: "/contact", priority: 0.4, freq: "monthly" as const },
  { path: "/about", priority: 0.3, freq: "yearly" as const, page: "about" },
  { path: "/faq", priority: 0.4, freq: "monthly" as const, page: "faq" },
  { path: "/delivery-policy", priority: 0.3, freq: "yearly" as const, page: "delivery" },
  { path: "/returns-policy", priority: 0.3, freq: "yearly" as const, page: "returns" },
  { path: "/privacy-policy", priority: 0.2, freq: "yearly" as const, page: "privacy" },
  { path: "/terms", priority: 0.2, freq: "yearly" as const, page: "terms" },
];

const newest = (dates: number[]) => (dates.length ? new Date(Math.max(...dates)) : undefined);

/** Dynamic multilingual sitemap with hreflang alternates for every URL. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [settings, entries, content, categories] = await Promise.all([
    getSettings({}),
    getSitemapEntries({}),
    getContentSitemap({}),
    getCategories({}),
  ]);
  const written = new Set(content.pages.map((p) => p.slug));
  const base = resolveBaseUrl(settings.seo.canonicalBase);
  const both = (path: string, extra: Omit<MetadataRoute.Sitemap[number], "url" | "alternates">) =>
    (["fr", "ar"] as const).map((locale) => ({
      url: `${base}/${locale}${path}`,
      alternates: { languages: { "fr-MA": `${base}/fr${path}`, "ar-MA": `${base}/ar${path}`, "x-default": `${base}/fr${path}` } },
      ...extra,
    }));
  const latest = {
    products: newest(entries.products.map((p) => p.updatedAt)),
    brands: newest(entries.brands.map((b) => b.updatedAt)),
  };
  // Categories without any published product are noindex: left out until they have one.
  const counts = categoryTreeCounts(categories);

  const pages = content.pages.filter((p) => !["about", "faq", "delivery", "returns", "privacy", "terms"].includes(p.slug));
  return [
    ...pages.flatMap((p) => both(`/p/${p.slug}`, { lastModified: new Date(p.updatedAt), priority: 0.4 })),
    ...(content.posts.length ? both("/blog", { lastModified: newest(content.posts.map((p) => p.updatedAt)), priority: 0.5 }) : []),
    ...content.posts.flatMap((p) => both(`/blog/${p.slug}`, { lastModified: new Date(p.updatedAt), priority: 0.5 })),
    ...STATIC_PATHS.filter((s) => !s.page || written.has(s.page)).flatMap((s) =>
      both(s.path, { lastModified: s.latest ? latest[s.latest] : undefined, changeFrequency: s.freq, priority: s.priority }),
    ),
    ...entries.categories
      .filter((c) => (counts.get(c.slug) ?? 0) > 0)
      .flatMap((c) => both(`/category/${c.slug}`, { lastModified: new Date(c.updatedAt), changeFrequency: "daily", priority: 0.8 })),
    ...entries.brands.flatMap((b) =>
      both(`/brand/${b.slug}`, { lastModified: new Date(b.updatedAt), changeFrequency: "weekly", priority: 0.5 }),
    ),
    ...entries.products.flatMap((p): MetadataRoute.Sitemap => {
      const extra = { lastModified: new Date(p.updatedAt), changeFrequency: "weekly" as const, priority: 0.7, images: p.image ? [photoUrl(base, p.image)] : undefined };
      // Without an Arabic text, only the French page is listed (the Arabic one is noindex).
      return p.translated ? both(`/product/${p.slug}`, extra) : [{ url: `${base}/fr/product/${p.slug}`, ...extra }];
    }),
  ];
}
