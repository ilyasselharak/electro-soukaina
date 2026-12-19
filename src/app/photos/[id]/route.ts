import { PHOTO_ID, storageUrl } from "@/lib/photos";

/** Product photos on the store's own domain, without the storage host's noindex header. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!PHOTO_ID.test(id)) return new Response(null, { status: 404 });
  const photo = await fetch(storageUrl(id), { cache: "no-store" });
  const type = photo.headers.get("content-type") ?? "";
  if (!photo.ok || !/^image\/(jpeg|png|webp|avif|gif)$/.test(type)) {
    return new Response(null, { status: photo.status >= 500 ? 502 : 404 });
  }
  const headers = new Headers({
    "Content-Type": type,
    // A stored file never changes: a new photo gets a new id.
    "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
  });
  const length = photo.headers.get("content-length");
  if (length) headers.set("Content-Length", length);
  return new Response(photo.body, { headers });
}
