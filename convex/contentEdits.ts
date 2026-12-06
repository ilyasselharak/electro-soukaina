import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import { buildProductSearchText } from "./lib/catalog";
import { vFaq, vSeo } from "./lib/validators";

/**
 * Original texts for imported products, written from the terminal (no admin session):
 *   npx convex run contentEdits:apply '{"items":[…],"dryRun":true}'
 *
 * Text fields only: never price, stock, images (except ALT text), slug, category or status.
 * Only draft products cloned from Electro Darna, unless allowPublished is set. Returns the previous
 * values so a run can be undone by applying them back. Edited parts are locked, so an Electro Darna
 * update never overwrites them without approval.
 */
const vChanges = v.object({
  nameFr: v.optional(v.string()),
  nameAr: v.optional(v.string()),
  shortDescriptionFr: v.optional(v.string()),
  shortDescriptionAr: v.optional(v.string()),
  descriptionFr: v.optional(v.string()),
  descriptionAr: v.optional(v.string()),
  seo: v.optional(vSeo),
  faqs: v.optional(v.array(vFaq)),
  imageAlts: v.optional(v.array(v.object({ publicId: v.string(), alt: v.string() }))),
});

const LIMITS: Record<string, number> = { nameFr: 160, nameAr: 160, shortDescriptionFr: 400, shortDescriptionAr: 400, descriptionFr: 8000, descriptionAr: 8000 };
type Group = "info" | "descriptions" | "seo" | "images";
const GROUP: Record<string, Group> = { nameFr: "info", nameAr: "info", faqs: "info", shortDescriptionFr: "descriptions", shortDescriptionAr: "descriptions", descriptionFr: "descriptions", descriptionAr: "descriptions", seo: "seo", imageAlts: "images" };

export const apply = internalMutation({
  args: {
    items: v.array(v.object({ sourceId: v.string(), changes: vChanges })),
    dryRun: v.boolean(),
    allowPublished: v.optional(v.boolean()),
  },
  handler: async (ctx, { items, dryRun, allowPublished }) => {
    const results = [];
    for (const { sourceId, changes } of items) {
      const product = await ctx.db.query("products").withIndex("by_source", (q) => q.eq("sourceId", sourceId)).first();
      if (!product) throw new ConvexError(`Aucun produit importé pour ${sourceId}.`);
      if (product.status !== "draft" && !allowPublished) throw new ConvexError(`${product.slug} n'est pas un brouillon : refusé.`);
      for (const [k, max] of Object.entries(LIMITS)) {
        const val = (changes as Record<string, unknown>)[k];
        if (typeof val === "string" && (!val.trim() || val.length > max)) throw new ConvexError(`${product.slug}: ${k} vide ou trop long.`);
      }

      const patch: Partial<Doc<"products">> = {};
      const before: Record<string, unknown> = {};
      const { imageAlts, ...fields } = changes;
      for (const [k, val] of Object.entries(fields)) {
        if (val === undefined) continue;
        before[k] = (product as Record<string, unknown>)[k] ?? null;
        (patch as Record<string, unknown>)[k] = val;
      }
      if (imageAlts) {
        const alts = new Map(imageAlts.map((a) => [a.publicId, a.alt]));
        before.imageAlts = product.images.map((i) => ({ publicId: i.publicId, alt: i.alt ?? "" }));
        patch.images = product.images.map((i) => (alts.has(i.publicId) ? { ...i, alt: alts.get(i.publicId) } : i));
      }
      const groups = [...new Set(Object.keys(changes).filter((k) => (changes as Record<string, unknown>)[k] !== undefined).map((k) => GROUP[k]))];
      results.push({ slug: product.slug, fields: Object.keys(before), lockGroups: groups, before });
      if (dryRun) continue;

      const next = { ...product, ...patch };
      const brand = product.brandId ? await ctx.db.get(product.brandId) : null;
      const category = await ctx.db.get(product.categoryId);
      const locked = new Set([...(product.lockedGroups ?? []), ...groups]);
      await ctx.db.patch(product._id, {
        ...patch,
        lockedGroups: [...locked],
        searchText: buildProductSearchText(next, brand?.name, category ? [category.nameFr, category.nameAr] : []),
        updatedAt: Date.now(),
      });
    }
    return { dryRun, results };
  },
});
