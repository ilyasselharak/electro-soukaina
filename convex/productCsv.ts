import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requirePermission } from "./lib/permissions";
import { logStock } from "./lib/stock";
import { buildProductSearchText } from "./lib/catalog";
import { roundMoney } from "./lib/utils";
import type { Doc } from "./_generated/dataModel";
import type { SyncGroup } from "./lib/validators";

export const rows = query({
  args: {},
  handler: async (ctx) => {
    await requirePermission(ctx, "catalog");
    const cats = new Map((await ctx.db.query("categories").collect()).map((c) => [c._id, c.slug]));
    const brands = new Map((await ctx.db.query("brands").collect()).map((b) => [b._id, b.name]));
    return (await ctx.db.query("products").collect()).map((p) => ({
      sku: p.sku, nameFr: p.nameFr, nameAr: p.nameAr, category: cats.get(p.categoryId) ?? "", brand: p.brandId ? (brands.get(p.brandId) ?? "") : "",
      price: p.price, oldPrice: p.oldPrice ?? "", stock: p.stock, status: p.status, warrantyFr: p.warrantyFr ?? "", seoTitleFr: p.seo?.titleFr ?? "", seoTitleAr: p.seo?.titleAr ?? "",
      seoDescriptionFr: p.seo?.descriptionFr ?? "", seoDescriptionAr: p.seo?.descriptionAr ?? "", variants: p.variants?.length ?? 0, sourceUrl: p.sourceUrl ?? "",
    }));
  },
});

const vRow = v.object({
  sku: v.string(), nameFr: v.optional(v.string()), nameAr: v.optional(v.string()), category: v.optional(v.string()), price: v.optional(v.number()), oldPrice: v.optional(v.number()),
  stock: v.optional(v.number()), status: v.optional(v.union(v.literal("published"), v.literal("draft"), v.literal("archived"))), warrantyFr: v.optional(v.string()),
  seoTitleFr: v.optional(v.string()), seoTitleAr: v.optional(v.string()), seoDescriptionFr: v.optional(v.string()), seoDescriptionAr: v.optional(v.string()),
});

/** Updates existing products by SKU (never creates or deletes). `dryRun` only reports. */
export const importRows = mutation({
  args: { rows: v.array(vRow), dryRun: v.boolean() },
  handler: async (ctx, { rows: input, dryRun }) => {
    const user = await requirePermission(ctx, "catalog");
    if (input.length > 200) throw new ConvexError({ code: "INVALID", message: "200 lignes maximum par envoi." });
    const result: { sku: string; result: "updated" | "same" | "error"; message: string }[] = [];
    for (const r of input) {
      const p = await ctx.db.query("products").withIndex("by_sku", (q) => q.eq("sku", r.sku.trim().toUpperCase())).first();
      const error = (message: string) => result.push({ sku: r.sku, result: "error", message });
      if (!p) { error("SKU inconnu"); continue; }
      if (r.price !== undefined && !(r.price > 0)) { error("Prix invalide"); continue; }
      if (r.stock !== undefined && (!Number.isInteger(r.stock) || r.stock < 0)) { error("Stock invalide"); continue; }
      if (p.variants?.length && ((r.price !== undefined && r.price !== p.price) || (r.stock !== undefined && r.stock !== p.stock))) { error("Produit à variantes : prix et stock se modifient dans la fiche"); continue; }
      const patch: Partial<Doc<"products">> = {};
      const locks = new Set<SyncGroup>(p.lockedGroups ?? []);
      const set = <K extends keyof Doc<"products">>(k: K, value: Doc<"products">[K], g?: SyncGroup) => {
        if (JSON.stringify(p[k] ?? null) === JSON.stringify(value ?? null)) return;
        patch[k] = value;
        if (g) locks.add(g);
      };
      if (r.nameFr?.trim()) set("nameFr", r.nameFr.trim().slice(0, 200), "info");
      if (r.nameAr?.trim()) set("nameAr", r.nameAr.trim().slice(0, 200), "info");
      if (r.warrantyFr !== undefined) set("warrantyFr", r.warrantyFr.trim() || undefined, "info");
      if (r.price !== undefined) set("price", roundMoney(r.price), "prices");
      if (r.oldPrice !== undefined) set("oldPrice", r.oldPrice > (r.price ?? p.price) ? roundMoney(r.oldPrice) : undefined, "prices");
      if (r.stock !== undefined) set("stock", r.stock, "stock");
      if (r.status) {
        if (r.status === "published" && (!p.images.length || !((r.price ?? p.price) > 0))) { error("Publication refusée : image ou prix manquant"); continue; }
        set("status", r.status);
      }
      if (r.category?.trim()) {
        const c = await ctx.db.query("categories").withIndex("by_slug", (q) => q.eq("slug", r.category!.trim())).first();
        if (!c) { error(`Catégorie inconnue : ${r.category}`); continue; }
        set("categoryId", c._id, "info");
      }
      const seo = { ...(p.seo ?? {}) };
      for (const [k, f] of [["seoTitleFr", "titleFr"], ["seoTitleAr", "titleAr"], ["seoDescriptionFr", "descriptionFr"], ["seoDescriptionAr", "descriptionAr"]] as const) if (r[k]?.trim()) seo[f] = r[k]!.trim();
      set("seo", Object.keys(seo).length ? seo : p.seo, "seo");
      if (!Object.keys(patch).length) { result.push({ sku: r.sku, result: "same", message: "Aucun changement" }); continue; }
      if (!dryRun) {
        const next = { ...p, ...patch };
        const brand = p.brandId ? await ctx.db.get(p.brandId) : null;
        const cat = await ctx.db.get(next.categoryId);
        await ctx.db.patch(p._id, { ...patch, lockedGroups: p.sourceId && locks.size ? [...locks] : p.lockedGroups, searchText: buildProductSearchText(next, brand?.name, [cat?.nameFr ?? "", cat?.nameAr ?? ""]), updatedAt: Date.now() });
        if (patch.stock !== undefined) await logStock(ctx, { productId: p._id, delta: patch.stock - p.stock, stockAfter: patch.stock, reason: "adjust", note: "CSV", userId: user._id });
      }
      result.push({ sku: r.sku, result: "updated", message: Object.keys(patch).join(", ") });
    }
    return result;
  },
});
