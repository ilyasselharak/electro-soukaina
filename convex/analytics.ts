import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requirePermission } from "./lib/permissions";
import { rateLimit } from "./lib/utils";

// First-party counters: totals per day, no visitor identity, no cookies, no IP.
const METRICS = ["visit", "page", "product_view", "category_view", "search", "add_to_cart", "remove_from_cart", "begin_checkout", "purchase", "whatsapp", "contact", "source"] as const;

const today = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);

export const track = mutation({
  args: { session: v.string(), events: v.array(v.object({ metric: v.string(), key: v.optional(v.string()) })) },
  handler: async (ctx, { session, events }) => {
    // "session" is a random value kept in the tab, used only to limit abuse. Not stored with the counts.
    if (!/^[a-z0-9]{8,40}$/.test(session)) return;
    await rateLimit(ctx, `track:${session}`, 400, 3600_000);
    const day = today();
    for (const e of events.slice(0, 20)) {
      // Purchases are counted from real orders, never from the browser.
      if (!(METRICS as readonly string[]).includes(e.metric) || e.metric === "purchase") continue;
      const key = (e.key ?? "").toLowerCase().replace(/[^\p{L}\p{N} ._/-]/gu, "").slice(0, 80);
      // A search that looks like a phone number or an e-mail is not kept.
      const safe = e.metric === "search" && (/\d{8,}/.test(key) || key.includes("@")) ? "" : key;
      const row = await ctx.db.query("analyticsDaily").withIndex("by_lookup", (q) => q.eq("day", day).eq("metric", e.metric).eq("key", safe)).first();
      if (row) await ctx.db.patch(row._id, { count: row.count + 1 });
      else await ctx.db.insert("analyticsDaily", { day, metric: e.metric, key: safe, count: 1 });
    }
  },
});

export const report = query({
  args: { days: v.number() },
  handler: async (ctx, { days }) => {
    await requirePermission(ctx, "stats");
    const n = Math.min(Math.max(days, 1), 92);
    const since = Date.now() - n * 86400_000;
    const from = new Date(since + 3600_000).toISOString().slice(0, 10);
    const rows = await ctx.db.query("analyticsDaily").withIndex("by_day_metric", (q) => q.gte("day", from)).collect();
    const orders = (await ctx.db.query("orders").order("desc").filter((q) => q.gte(q.field("_creationTime"), since)).collect()).filter((o) => o.status !== "cancelled" && o.status !== "returned");
    const total = (m: string) => rows.filter((r) => r.metric === m).reduce((s, r) => s + r.count, 0);
    const top = (m: string, take = 10) => {
      const map = new Map<string, number>();
      for (const r of rows) if (r.metric === m && r.key) map.set(r.key, (map.get(r.key) ?? 0) + r.count);
      return [...map].sort((a, b) => b[1] - a[1]).slice(0, take).map(([key, count]) => ({ key, count }));
    };
    const sold = new Map<string, { name: string; quantity: number; revenue: number }>();
    for (const o of orders) for (const i of o.items) {
      const s = sold.get(i.productId) ?? { name: i.nameFr, quantity: 0, revenue: 0 };
      sold.set(i.productId, { name: s.name, quantity: s.quantity + i.quantity, revenue: s.revenue + i.lineTotal });
    }
    const daily = new Map<string, { visits: number; orders: number; revenue: number }>();
    for (const r of rows) if (r.metric === "visit") daily.set(r.day, { ...(daily.get(r.day) ?? { orders: 0, revenue: 0 }), visits: (daily.get(r.day)?.visits ?? 0) + r.count });
    for (const o of orders) {
      const d = new Date(o._creationTime + 3600_000).toISOString().slice(0, 10);
      const x = daily.get(d) ?? { visits: 0, orders: 0, revenue: 0 };
      daily.set(d, { ...x, orders: x.orders + 1, revenue: x.revenue + o.total });
    }
    const visits = total("visit");
    return {
      since: rows.length ? rows.reduce((m, r) => (r.day < m ? r.day : m), rows[0].day) : null,
      visits, pages: total("page"), productViews: total("product_view"), addToCart: total("add_to_cart"), checkouts: total("begin_checkout"), whatsapp: total("whatsapp"), contact: total("contact"),
      orders: orders.length, revenue: orders.reduce((s, o) => s + o.total, 0),
      conversion: visits ? orders.length / visits : null,
      topProducts: top("product_view"), topCategories: top("category_view"), searches: top("search"), sources: top("source"),
      sold: [...sold.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10),
      daily: [...daily].sort((a, b) => a[0].localeCompare(b[0])).map(([day, x]) => ({ day, ...x })),
    };
  },
});
