// Used for canonicals, hreflang, sitemap and robots. The domain is set with
// NEXT_PUBLIC_SITE_URL (or Admin → SEO) and always goes through canonicalOrigin().

/** The one host the live store is served on: every other host of the store redirects here. */
export const PRODUCTION_ORIGIN = "https://www.electro-soukaina.ma";
const PRODUCTION_HOST = new URL(PRODUCTION_ORIGIN).hostname;
/** Hosts that redirect to PRODUCTION_ORIGIN (apex), so a canonical must never use them. */
const PRODUCTION_ALIASES = new Set([PRODUCTION_HOST, PRODUCTION_HOST.replace(/^www\./, "")]);
const DEV_ORIGIN = "http://localhost:3000";
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/;

export function isLocalOrigin(origin: string) {
  try {
    return LOCAL_HOST.test(new URL(origin).hostname);
  } catch {
    return false;
  }
}

/**
 * Turns a configured base URL (Admin → SEO canonical base or NEXT_PUBLIC_SITE_URL)
 * into the origin used in canonicals, hreflang, sitemap and robots:
 * - the store's apex or www host, on http or https → PRODUCTION_ORIGIN;
 * - any other valid URL → its origin (no path, no trailing slash);
 * - empty, invalid or local → PRODUCTION_ORIGIN in a production build, localhost in dev.
 */
export function canonicalOrigin(
  configured?: string | null,
  production: boolean = process.env.NODE_ENV === "production",
): string {
  const fallback = production ? PRODUCTION_ORIGIN : DEV_ORIGIN;
  const raw = configured?.trim();
  if (!raw) return fallback;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return fallback;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return fallback;
  if (PRODUCTION_ALIASES.has(url.hostname)) return PRODUCTION_ORIGIN;
  if (LOCAL_HOST.test(url.hostname)) return production ? PRODUCTION_ORIGIN : url.origin;
  return url.origin;
}

/** Origin from NEXT_PUBLIC_SITE_URL, normalised (never localhost in a production build). */
export const SITE_URL = canonicalOrigin(process.env.NEXT_PUBLIC_SITE_URL);
/** True only in development: a production build never resolves to a local address. */
export const SITE_IS_LOCAL = isLocalOrigin(SITE_URL);
export const SITE_NAME = "Electro Soukaina";
/** Arabic spelling of the store name, as written across src/messages/ar.json. */
export const SITE_NAME_AR = "إلكترو سكينة";
export const LOCALES = ["fr", "ar"] as const;
export type AppLocale = (typeof LOCALES)[number];

export function absoluteUrl(path: string) {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
