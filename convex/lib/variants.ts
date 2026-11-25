import type { Doc } from "../_generated/dataModel";

// A cart line is identified by "<productId>" or "<productId>~<variantId>".
export const LINE_SEPARATOR = "~";

export function splitLineKey(key: string) {
  const i = key.indexOf(LINE_SEPARATOR);
  return i === -1 ? { productId: key, variantId: undefined } : { productId: key.slice(0, i), variantId: key.slice(i + 1) };
}

type Priced = Pick<Doc<"products">, "price" | "oldPrice" | "stock" | "sku" | "variants">;

/** Price, stock and reference of what is really bought. null = the choice is missing or unknown. */
export function pickVariant(p: Priced, variantId: string | undefined) {
  if (!p.variants?.length) return variantId ? null : { price: p.price, oldPrice: p.oldPrice, stock: p.stock, sku: p.sku, variant: undefined };
  const variant = p.variants.find((x) => x.id === variantId);
  if (!variant) return null;
  return { price: variant.price, oldPrice: variant.oldPrice, stock: variant.stock, sku: variant.sku ?? p.sku, variant };
}

/** Keeps the product's own price (lowest) and stock (total) in step with its variants. */
export function variantTotals(variants: NonNullable<Doc<"products">["variants"]>) {
  const sellable = variants.filter((x) => x.stock > 0);
  const cheapest = [...(sellable.length ? sellable : variants)].sort((a, b) => a.price - b.price)[0];
  return { price: cheapest.price, oldPrice: cheapest.oldPrice, stock: variants.reduce((s, x) => s + x.stock, 0) };
}
