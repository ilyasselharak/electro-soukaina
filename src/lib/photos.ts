import { env } from "./env";

/**
 * Convex serves stored files with "X-Robots-Tag: noindex, nofollow", so Google
 * must never be given those addresses. Search engines, feeds and social cards
 * get the same photo from the store's own domain instead.
 */
const STORAGE_PREFIX = `${env.NEXT_PUBLIC_CONVEX_URL.replace(/\/+$/, "")}/api/storage/`;
export const PHOTO_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const storageUrl = (id: string) => `${STORAGE_PREFIX}${id}`;

/** Full-size photo on the store's domain (/photos/<id>); other hosts are left as they are. */
export function photoUrl(base: string, url: string) {
  const id = url.startsWith(STORAGE_PREFIX) ? url.slice(STORAGE_PREFIX.length) : "";
  return PHOTO_ID.test(id) ? `${base}/photos/${id}` : url;
}

/** Light version for social cards: WhatsApp skips previews of heavy images. */
export function socialPhotoUrl(base: string, url: string) {
  return url.startsWith(STORAGE_PREFIX) ? `${base}/_next/image?url=${encodeURIComponent(url)}&w=1200&q=75` : url;
}
