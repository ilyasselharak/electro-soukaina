import { getListing, getProductBySlug, getSettings } from "@/lib/convex-server";
import { plainText } from "@/lib/meta-text";
import { photoUrl } from "@/lib/photos";
import { resolveBaseUrl } from "@/lib/seo";

export const revalidate = 3600;

const PAGE_SIZE = 60;

const escapeXml = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
const tag = (name: string, value?: string) => (value ? `<g:${name}>${escapeXml(value)}</g:${name}>` : "");
const mad = (n: number) => `${n.toFixed(2)} MAD`;

async function publishedSlugs() {
  const slugs: string[] = [];
  for (let page = 1; ; page++) {
    const data = await getListing({ page, pageSize: PAGE_SIZE });
    slugs.push(...(data?.items ?? []).map((p) => p.slug));
    if (!data || page >= data.pageCount) return [...new Set(slugs)];
  }
}

/** French product feed for Google Merchant Center, always the same data as the product pages. */
export async function GET() {
  const [settings, slugs] = await Promise.all([getSettings({}), publishedSlugs()]);
  const base = resolveBaseUrl(settings.seo.canonicalBase);
  const items: string[] = [];
  for (let i = 0; i < slugs.length; i += 10) {
    const batch = await Promise.all(slugs.slice(i, i + 10).map((slug) => getProductBySlug({ slug })));
    for (const res of batch) {
      if (res?.kind !== "product") continue;
      const p = res.product;
      // Google refuses items without a photo or a price.
      if (p.seo?.noindex || !p.images.length || p.price <= 0) continue;
      const gtin = p.barcode && /^(\d{8}|\d{12,14})$/.test(p.barcode) ? p.barcode : undefined;
      // Without a known barcode nothing is claimed: "identifier_exists=no" would be false for branded products.
      // Our own "ES-…" references are not manufacturer part numbers.
      const mpn = p.sku.startsWith("ES-") ? undefined : p.sku;
      const onSale = p.oldPrice !== undefined && p.oldPrice > p.price;
      const [main, ...more] = p.images.map((img) => photoUrl(base, img.url));
      items.push(
        [
          "<item>",
          tag("id", p.sku),
          tag("title", p.nameFr.slice(0, 150)),
          tag("description", (plainText(p.descriptionFr || p.shortDescriptionFr || "") || p.nameFr).slice(0, 5000)),
          tag("link", `${base}/fr/product/${p.slug}`),
          tag("image_link", main),
          ...more.slice(0, 10).map((url) => tag("additional_image_link", url)),
          tag("availability", p.stock > 0 ? "in_stock" : "out_of_stock"),
          tag("price", mad(onSale ? p.oldPrice! : p.price)),
          onSale ? tag("sale_price", mad(p.price)) : "",
          tag("condition", "new"),
          tag("brand", p.brandDetail?.name),
          tag("gtin", gtin),
          tag("mpn", mpn),
          tag("product_type", [p.parentCategory?.nameFr, p.category?.nameFr].filter(Boolean).join(" > ")),
          "</item>",
        ]
          .filter(Boolean)
          .join("\n"),
      );
    }
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${escapeXml(settings.storeName)}</title>
<link>${base}/fr</link>
<description>${escapeXml(`Catalogue ${settings.storeName}`)}</description>
${items.join("\n")}
</channel>
</rss>
`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
