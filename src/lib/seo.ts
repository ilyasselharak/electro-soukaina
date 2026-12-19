import "server-only";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getSettings } from "./convex-server";
import { ogImageUrl, cldUrl, type ImageAsset } from "./cloudinary";
import { plainText } from "./meta-text";
import { photoUrl, socialPhotoUrl } from "./photos";
import { SITE_URL, SITE_NAME, SITE_NAME_AR, canonicalOrigin, isLocalOrigin, type AppLocale } from "./site";
import { formatPrice } from "./format";

/** Canonical origin from Admin → SEO (else NEXT_PUBLIC_SITE_URL), always normalised to the live host. */
export function resolveBaseUrl(canonicalBase?: string | null) {
  return canonicalBase?.trim() ? canonicalOrigin(canonicalBase) : SITE_URL;
}

export async function getBaseUrl() {
  const settings = await getSettings({});
  return resolveBaseUrl(settings.seo.canonicalBase);
}

/** Longest title Google shows in full; the store name is only added when the whole title fits. */
export const TITLE_MAX = 60;
const TITLE_EDGES = /^[\s|–—:·•,-]+|[\s|–—:·•,-]+$/gu;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Store name in the page language: Arabic spelling on AR pages. */
export function localStoreName(locale: AppLocale, storeName: string = SITE_NAME) {
  return locale === "ar" ? SITE_NAME_AR : storeName;
}

/** Matches the store name in Latin ("Electro Soukaina", "electro-soukaina") or Arabic script. */
function storeNamePattern(storeName: string) {
  const names = [String.raw`electro[\s-]*soukaina`, String.raw`إلكترو\s*سكينة`];
  if (storeName && !/^electro[\s-]*soukaina$/i.test(storeName)) names.push(escapeRe(storeName));
  return new RegExp(names.join("|"), "giu");
}

/**
 * Final <title>: a title that already names the store once is used as written;
 * otherwise " | <store name>" is added only when the whole title stays within
 * TITLE_MAX characters (nothing is ever cut). A title naming the store twice
 * (e.g. two titles glued together) keeps its longest part, then the same rule.
 */
export function storeTitle(title: string, locale: AppLocale, storeName: string = SITE_NAME) {
  const re = storeNamePattern(storeName);
  const hits = title.match(re)?.length ?? 0;
  if (hits === 1) return title.trim();
  let core = title.trim();
  if (hits > 1) {
    const parts = title.split(re).map((x) => x.replace(TITLE_EDGES, "")).filter(Boolean);
    core = parts.reduce((a, b) => (b.length > a.length ? b : a), "");
    if (!core) return localStoreName(locale, storeName);
  }
  const full = `${core} | ${localStoreName(locale, storeName)}`;
  return [...full].length <= TITLE_MAX ? full : core;
}

/**
 * Title and description of the 404 page. Used by not-found.tsx and by every page whose
 * record is missing: the browser keeps the page's own metadata once the 404 is shown.
 */
export async function notFoundMetadata(locale: AppLocale): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "errors" });
  const title = storeTitle(t("notFoundTitle"), locale);
  const description = t("notFoundText");
  return { title: { absolute: title }, description, openGraph: { title, description }, twitter: { title, description } };
}

type PageMetaInput = {
  locale: AppLocale;
  /** Path without locale prefix, e.g. "/product/frigo" ("" for home). */
  path: string;
  title?: string;
  description?: string;
  image?: ImageAsset | null;
  keywords?: string[];
  canonical?: string;
  ogTitle?: string;
  ogDescription?: string;
  noindex?: boolean;
  nofollow?: boolean;
  paired?: boolean;
  type?: "website" | "article";
  /** Use the title as-is (no store name added, no clean-up). */
  absoluteTitle?: boolean;
};

/** Localised metadata with canonical, hreflang alternates, Open Graph and Twitter cards. */
export async function buildMetadata(input: PageMetaInput): Promise<Metadata> {
  const settings = await getSettings({});
  const base = resolveBaseUrl(settings.seo.canonicalBase);
  const seo = settings.seo;
  const isAr = input.locale === "ar";
  const siteTitle = (isAr ? seo.siteTitleAr : seo.siteTitleFr) || SITE_NAME;
  const description =
    input.description || (isAr ? seo.siteDescriptionAr : seo.siteDescriptionFr) || undefined;
  const url = `${base}/${input.locale}${input.path}`;
  const canonical = input.canonical || url;
  const source = ogImageUrl(input.image) ?? ogImageUrl(seo.ogImage ?? null);
  const image = source && socialPhotoUrl(base, source);
  // Only Cloudinary pads the photo to 1200×630: other photos keep their own, undeclared size.
  const size = source?.includes("/image/upload/") ? { width: 1200, height: 630 } : {};
  // Never indexed while the address is a local one (development only: production never resolves to localhost).
  const index = seo.robotsIndex && !input.noindex && !isLocalOrigin(base);
  const follow = seo.robotsFollow && !input.nofollow;
  // Always absolute: the layout template would add the store name a second time.
  const title = input.title
    ? input.absoluteTitle
      ? input.title
      : storeTitle(input.title, input.locale, settings.storeName || SITE_NAME)
    : siteTitle;
  const keywords = [...(input.keywords ?? []), ...(input.keywords?.length ? [] : seo.keywords ?? [])];

  return {
    metadataBase: new URL(base),
    title: { absolute: title },
    description,
    keywords: keywords.length ? keywords : undefined,
    alternates: {
      canonical,
      // No hreflang pair when the other language has no real version.
      languages: input.paired === false ? undefined : {
        "fr-MA": `${base}/fr${input.path}`,
        "ar-MA": `${base}/ar${input.path}`,
        "x-default": `${base}/fr${input.path}`,
      },
    },
    openGraph: {
      type: input.type ?? "website",
      url,
      siteName: settings.storeName || SITE_NAME,
      title: input.ogTitle || input.title || siteTitle,
      description: input.ogDescription || description,
      locale: isAr ? "ar_MA" : "fr_MA",
      alternateLocale: isAr ? ["fr_MA"] : ["ar_MA"],
      images: image ? [{ url: image, ...size }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: input.ogTitle || input.title || siteTitle,
      description: input.ogDescription || description,
      images: image ? [image] : undefined,
      site: seo.twitterHandle || undefined,
    },
    robots: {
      index,
      follow,
      googleBot: { index, follow, "max-image-preview": "large", "max-snippet": -1 },
    },
  };
}

/* ------------------------------ Structured data ------------------------------ */

export function breadcrumbJsonLd(base: string, items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: `${base}${it.path}`,
    })),
  };
}

/** Products of a listing page, in the order shown. */
export function itemListJsonLd(base: string, locale: AppLocale | string, products: { slug: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    numberOfItems: products.length,
    itemListElement: products.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${base}/${locale}/product/${p.slug}` })),
  };
}

export function organizationJsonLd(
  base: string,
  settings: Awaited<ReturnType<typeof getSettings>>,
) {
  const sameAs = Object.values(settings.social).filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${base}/#organization`,
    name: settings.storeName,
    url: base,
    logo: settings.logo ? photoUrl(base, cldUrl(settings.logo, { width: 512 })!) : undefined,
    email: settings.email || undefined,
    telephone: settings.phone || undefined,
    sameAs: sameAs.length ? sameAs : undefined,
  };
}

export function websiteJsonLd(base: string, locale: AppLocale, name: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${base}/#website`,
    url: `${base}/${locale}`,
    name,
    inLanguage: locale === "ar" ? "ar-MA" : "fr-MA",
    publisher: { "@id": `${base}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${base}/${locale}/search?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

export function localBusinessJsonLd(
  base: string,
  locale: AppLocale,
  settings: Awaited<ReturnType<typeof getSettings>>,
) {
  const address = locale === "ar" ? settings.addressAr : settings.addressFr;
  if (!address && !settings.phone) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ElectronicsStore",
    "@id": `${base}/#store`,
    name: settings.storeName,
    url: base,
    image: settings.logo ? photoUrl(base, cldUrl(settings.logo, { width: 512 })!) : undefined,
    telephone: settings.phone || undefined,
    email: settings.email || undefined,
    priceRange: "$$",
    currenciesAccepted: "MAD",
    paymentAccepted: "Cash",
    address: address
      ? {
          "@type": "PostalAddress",
          streetAddress: address,
          addressLocality: settings.city || undefined,
          addressCountry: "MA",
        }
      : undefined,
  };
}

type ProductForLd = {
  variants: { price: number }[];
  slug: string;
  nameFr: string;
  nameAr: string;
  sku: string;
  barcode?: string;
  price: number;
  stock: number;
  images: ImageAsset[];
  descriptionFr: string;
  descriptionAr: string;
  shortDescriptionFr?: string;
  shortDescriptionAr?: string;
  brandDetail: { name: string } | null;
  category: { nameFr: string; nameAr: string } | null;
  warrantyFr?: string;
  ratingAvg: number;
  ratingCount: number;
};

/** Product JSON-LD with an accurate Offer (price in MAD, live availability) and approved-review rating. */
export function productJsonLd(base: string, locale: AppLocale, p: ProductForLd) {
  const isAr = locale === "ar";
  const description = (isAr ? p.shortDescriptionAr || p.descriptionAr : p.shortDescriptionFr || p.descriptionFr) || undefined;
  const url = `${base}/${locale}/product/${p.slug}`;
  const offer = {
    url,
    priceCurrency: "MAD",
    availability: p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    itemCondition: "https://schema.org/NewCondition",
    seller: { "@id": `${base}/#organization` },
  };
  const prices = p.variants.map((x) => x.price);
  // Our own "ES-…" references are not manufacturer part numbers.
  const mpn = p.sku.startsWith("ES-") ? undefined : p.sku;
  // Delivery and return details are added only once the store's policies are known.
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": url,
    url,
    name: isAr ? p.nameAr : p.nameFr,
    sku: p.sku,
    gtin13: p.barcode && /^\d{13}$/.test(p.barcode) ? p.barcode : undefined,
    mpn,
    description: (description && plainText(description).slice(0, 5000)) || (isAr ? p.nameAr : p.nameFr),
    image: p.images.filter((img) => img.url).map((img) => photoUrl(base, img.url)),
    brand: p.brandDetail ? { "@type": "Brand", name: p.brandDetail.name } : undefined,
    aggregateRating: p.ratingCount > 0 ? { "@type": "AggregateRating", ratingValue: p.ratingAvg.toFixed(1), reviewCount: p.ratingCount, bestRating: 5, worstRating: 1 } : undefined,
    offers: prices.length > 1 && new Set(prices).size > 1
      ? { "@type": "AggregateOffer", ...offer, lowPrice: Math.min(...prices).toFixed(2), highPrice: Math.max(...prices).toFixed(2), offerCount: prices.length }
      : { "@type": "Offer", ...offer, price: p.price.toFixed(2) },
  };
}

export function faqJsonLd(items: { q: string; a: string }[]) {
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
}

export function priceText(price: number, locale: AppLocale) {
  return formatPrice(price, locale);
}
