// Used for canonicals, hreflang, sitemap and robots. The domain is set with
// NEXT_PUBLIC_SITE_URL (or Admin → SEO); until then a deployed site stays out of the index.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
export const SITE_IS_LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)/.test(SITE_URL);
export const SITE_NAME = "Electro Soukaina";
export const LOCALES = ["fr", "ar"] as const;
export type AppLocale = (typeof LOCALES)[number];

export function absoluteUrl(path: string) {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
