"use client";

import { ConvexHttpClient } from "convex/browser";
import { api } from "@convex/_generated/api";

// Store events: a first-party counter (totals per day, nothing about the visitor) and,
// only when the admin has connected them, GA4 / Tag Manager / Meta Pixel.
// Names, phones, e-mails and addresses are never passed here.

type Item = { _id: string; nameFr: string; price: number; brand?: { name: string } | null };
type Metric = "visit" | "page" | "product_view" | "category_view" | "search" | "add_to_cart" | "remove_from_cart" | "begin_checkout" | "purchase" | "whatsapp" | "contact" | "source";
declare global {
  interface Window { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void; fbq?: (...a: unknown[]) => void }
}

const queue: { metric: string; key?: string }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let client: ConvexHttpClient | null = null;

function session() {
  try {
    let id = sessionStorage.getItem("es-s");
    if (!id) sessionStorage.setItem("es-s", (id = crypto.randomUUID().replace(/-/g, "")));
    return id;
  } catch {
    return null;
  }
}
function flush() {
  timer = null;
  const id = session();
  const events = queue.splice(0, 20);
  if (!id || !events.length) return;
  client ??= new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
  client.mutation(api.analytics.track, { session: id, events }).catch(() => {});
}
export function count(metric: Metric, key?: string) {
  if (typeof window === "undefined") return;
  queue.push({ metric, key });
  timer ??= setTimeout(flush, 1500);
}
if (typeof window !== "undefined") window.addEventListener("pagehide", flush);

const GA: Partial<Record<Metric, string>> = { product_view: "view_item", add_to_cart: "add_to_cart", remove_from_cart: "remove_from_cart", begin_checkout: "begin_checkout", purchase: "purchase" };
const META: Partial<Record<Metric, string>> = { product_view: "ViewContent", add_to_cart: "AddToCart", begin_checkout: "InitiateCheckout", purchase: "Purchase" };

/** Never throws: analytics must not break an order. */
export function external(metric: Metric, items: (Item & { quantity?: number })[], extra: Record<string, unknown> = {}) {
  try {
    const value = items.reduce((s, i) => s + i.price * (i.quantity ?? 1), 0);
    const ga = GA[metric];
    if (ga) window.gtag?.("event", ga, { currency: "MAD", value, items: items.map((i) => ({ item_id: i._id, item_name: i.nameFr, item_brand: i.brand?.name, price: i.price, quantity: i.quantity ?? 1 })), ...extra });
    const fb = META[metric];
    if (fb) window.fbq?.("track", fb, { currency: "MAD", value, content_ids: items.map((i) => i._id), content_type: "product" });
  } catch { /* ignored */ }
}
export function trackStore(metric: Metric, item: Item, opts: { quantity?: number } = {}) {
  count(metric, item.nameFr);
  external(metric, [{ ...item, quantity: opts.quantity }]);
}
