import { v, ConvexError, type Infer } from "convex/values";
import { action, internalAction, internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { requirePermission } from "./lib/permissions";
import { buildProductSearchText } from "./lib/catalog";
import { roundMoney, slugify } from "./lib/utils";
import { logStock } from "./lib/stock";
import { variantTotals } from "./lib/variants";
import { uploadFromUrl } from "./cloudinary";
import { fetchSource, normalizeName, type SourceItem } from "./lib/source";
import { SYNC_GROUPS, vImage, vSyncGroup, type SyncGroup } from "./lib/validators";

/**
 * Import and synchronisation with Electro Darna.
 * Convex env: SOURCE_CONVEX_URL (its production https://….convex.cloud), SOURCE_SITE_URL (optional).
 * Every source product has one row in sourceMappings. Parts edited by hand here
 * (products.lockedGroups) are skipped unless an admin forces them.
 */

const PER_STEP = 3;

type LocalProduct = { id: Id<"products">; name: string; slug: string; sku: string; sourceId?: string; price: number; oldPrice?: number; stock: number; status: string; locked: SyncGroup[]; images: number };
type LocalMapping = { id: Id<"sourceMappings">; sourceId: string; sourceUrl: string; productId: Id<"products">; applied: Record<string, string>; state: string };
type State = { products: LocalProduct[]; mappings: LocalMapping[] };

export type PreviewRow = {
  sourceId: string; name: string; url: string; category: string; target: string; brand: string | null; price: number; oldPrice: number | null; available: boolean;
  variants: number; images: number; image: string | null; notes: string[]; state: "new" | "linked" | "changed" | "unavailable" | "hidden" | "duplicate";
  changes: SyncGroup[]; locked: SyncGroup[]; duplicateName: string | null; productId: Id<"products"> | null; localPrice: number | null; localStock: number | null; sourceStock: number | null;
};
export type Preview = { rows: PreviewRow[]; missing: { sourceId: string; url: string; name: string; productId: Id<"products"> }[]; fetchedAt: number };

export const _guard = internalQuery({
  args: {},
  handler: async (ctx) => {
    const u = await requirePermission(ctx, "catalog");
    return { id: u._id, name: u.name ?? u.email ?? "Admin" };
  },
});

export const _state = internalQuery({
  args: {},
  handler: async (ctx): Promise<State> => {
    const products = await ctx.db.query("products").collect();
    const mappings = await ctx.db.query("sourceMappings").collect();
    return {
      products: products.map((p) => ({ id: p._id, name: p.nameFr, slug: p.slug, sku: p.sku, sourceId: p.sourceId, price: p.price, oldPrice: p.oldPrice, stock: p.stock, status: p.status, locked: p.lockedGroups ?? [], images: p.images.length })),
      mappings: mappings.map((m) => ({ id: m._id, sourceId: m.sourceId, sourceUrl: m.sourceUrl, productId: m.productId, applied: m.applied, state: m.state })),
    };
  },
});


function duplicateOf(item: SourceItem, state: State) {
  const name = normalizeName(item.nameFr);
  return state.products.find(
    (p) =>
      p.sourceId !== item.sourceId && (normalizeName(p.name) === name || (item.sku && p.sku === item.sku.toUpperCase()) || (!p.sourceId && p.slug === slugify(item.slug))),
  );
}

/** What an import or update would do. Changes nothing. */
export const preview = action({
  args: {},
  handler: async (ctx): Promise<Preview> => {
    await ctx.runQuery(internal.importer._guard, {});
    const items = await fetchSource();
    const state: State = await ctx.runQuery(internal.importer._state, {});
    const maps = new Map(state.mappings.map((m) => [m.sourceId, m]));
    const products = new Map(state.products.map((p) => [p.id, p]));
    const seen = new Set(items.map((i) => i.sourceId));
    const rows = items.map((i): PreviewRow => {
      const m = maps.get(i.sourceId);
      const p = m ? products.get(m.productId) : undefined;
      const changes = p && m ? SYNC_GROUPS.filter((g) => m.applied[g] !== i.prints[g]) : [];
      const dup = p ? undefined : duplicateOf(i, state);
      return {
        sourceId: i.sourceId, name: i.nameFr, url: i.url, category: i.sourceCategory, target: i.categorySlug, brand: i.brand ?? null, price: i.price, oldPrice: i.oldPrice ?? null,
        available: i.available, variants: i.variants.length, images: i.images.length, image: i.images[0]?.url ?? null, notes: i.notes,
        state: p ? (!i.available ? "unavailable" : changes.length ? "changed" : "linked") : dup ? "duplicate" : i.available ? "new" : "hidden",
        changes, locked: p?.locked.filter((g) => changes.includes(g)) ?? [], duplicateName: dup?.name ?? null,
        productId: p?.id ?? null, localPrice: p?.price ?? null, localStock: p?.stock ?? null, sourceStock: i.stockTracked ? i.stock : null,
      };
    });
    const missing = state.mappings.filter((m) => !seen.has(m.sourceId)).map((m) => ({ sourceId: m.sourceId, url: m.sourceUrl, name: products.get(m.productId)?.name ?? "?", productId: m.productId }));
    return { rows, missing, fetchedAt: Date.now() };
  },
});

export const jobs = query({
  args: {},
  handler: async (ctx) => {
    await requirePermission(ctx, "catalog");
    return ctx.db.query("importJobs").order("desc").take(30);
  },
});

export const jobLogs = query({
  args: { jobId: v.id("importJobs") },
  handler: async (ctx, { jobId }) => {
    await requirePermission(ctx, "catalog");
    return ctx.db.query("importLogs").withIndex("by_job", (q) => q.eq("jobId", jobId)).take(1000);
  },
});

const startArgs = {
  kind: v.union(v.literal("import"), v.literal("update")),
  sourceIds: v.array(v.string()),
  groups: v.array(vSyncGroup),
  publish: v.boolean(),
  /** Also overwrite parts edited by hand, and import possible duplicates. */
  force: v.boolean(),
};

async function begin(ctx: MutationCtx, args: { kind: "import" | "update"; sourceIds: string[]; groups: SyncGroup[]; publish: boolean; force: boolean }, user?: { id?: Id<"users">; name: string }) {
  const ids = [...new Set(args.sourceIds)];
  if (!ids.length || ids.length > 1000) throw new ConvexError({ code: "INVALID", message: "Sélectionnez entre 1 et 1000 produits." });
  if (args.kind === "update" && !args.groups.length) throw new ConvexError({ code: "INVALID", message: "Choisissez au moins un élément à mettre à jour." });
  const running = (await ctx.db.query("importJobs").order("desc").take(5)).find((j) => j.status === "running" && Date.now() - j._creationTime < 30 * 60_000);
  if (running) throw new ConvexError({ code: "BUSY", message: "Une importation est déjà en cours." });
  const jobId = await ctx.db.insert("importJobs", { kind: args.kind, groups: args.groups, publish: args.publish, force: args.force, status: "running", total: ids.length, done: 0, created: 0, updated: 0, skipped: 0, failed: 0, userId: user?.id, userName: user?.name });
  await ctx.scheduler.runAfter(0, internal.importer.step, { jobId, sourceIds: ids });
  return jobId;
}

export const start = mutation({
  args: startArgs,
  handler: async (ctx, args) => {
    const u = await requirePermission(ctx, "catalog");
    return begin(ctx, args, { id: u._id, name: u.name ?? u.email ?? "Admin" });
  },
});

/** Same, from the terminal (first fill): npx convex run importer:startCli '{"publish":false}' */
export const startCli = internalAction({
  args: { publish: v.optional(v.boolean()), limit: v.optional(v.number()) },
  handler: async (ctx, { publish, limit }): Promise<{ queued: number }> => {
    const items = await fetchSource();
    const state: State = await ctx.runQuery(internal.importer._state, {});
    const have = new Set(state.mappings.map((m) => m.sourceId));
    const ids = items.filter((i) => i.available && !have.has(i.sourceId)).map((i) => i.sourceId).slice(0, limit ?? 1000);
    if (ids.length) await ctx.runMutation(internal.importer._begin, { sourceIds: ids, publish: publish ?? false });
    return { queued: ids.length };
  },
});
export const _begin = internalMutation({
  args: { sourceIds: v.array(v.string()), publish: v.boolean() },
  handler: async (ctx, { sourceIds, publish }) => begin(ctx, { kind: "import", sourceIds, publish, groups: [...SYNC_GROUPS], force: false }, { name: "Terminal" }),
});

export const step = internalAction({
  args: { jobId: v.id("importJobs"), sourceIds: v.array(v.string()) },
  handler: async (ctx, { jobId, sourceIds }): Promise<void> => {
    const batch = sourceIds.slice(0, PER_STEP);
    try {
      const items = await fetchSource();
      const state: State = await ctx.runQuery(internal.importer._state, {});
      const job: Doc<"importJobs"> | null = await ctx.runQuery(internal.importer._job, { jobId });
      if (!job || job.status !== "running") return;
      const byId = new Map(items.map((i) => [i.sourceId, i]));
      for (const id of batch) {
        const item = byId.get(id);
        let uploaded: Infer<typeof vImage>[] = [];
        try {
          if (!item) {
            await ctx.runMutation(internal.importer._log, { jobId, sourceId: id, name: id, result: "skipped", message: "Produit introuvable chez Electro Darna." });
            continue;
          }
          const mapping = state.mappings.find((m) => m.sourceId === id);
          const product = mapping && state.products.find((p) => p.id === mapping.productId);
          if (job.kind === "update" && !product) {
            await ctx.runMutation(internal.importer._log, { jobId, sourceId: id, name: item.nameFr, result: "skipped", message: "Pas encore importé." });
            continue;
          }
          if (!product && !job.force) {
            const dup = duplicateOf(item, state);
            if (dup) {
              await ctx.runMutation(internal.importer._log, { jobId, sourceId: id, name: item.nameFr, result: "skipped", message: `Doublon possible de « ${dup.name} ».` });
              continue;
            }
          }
          const wantsImages = !product || (job.kind === "update" && job.groups.includes("images") && mapping!.applied.images !== item.prints.images && (job.force || !product.locked.includes("images")));
          let imageErrors = 0;
          if (wantsImages) {
            for (const img of item.images) {
              try {
                uploaded.push({ ...(await uploadFromUrl(ctx, img.url)), alt: img.alt });
              } catch (e) {
                imageErrors++;
                console.warn("image", img.url, e);
              }
            }
            if (product && imageErrors) throw new Error("Images incomplètes : aucune image remplacée.");
          }
          const { prints, ...data } = item;
          if (imageErrors) data.notes = [...data.notes, `${imageErrors} image(s) non importée(s).`];
          await ctx.runMutation(internal.importer.apply, { jobId, item: data, prints, images: wantsImages ? uploaded : null });
          uploaded = [];
        } catch (e) {
          if (uploaded.length) await ctx.runAction(internal.cloudinary.destroyMany, { publicIds: uploaded.map((i) => i.publicId) });
          await ctx.runMutation(internal.importer._log, { jobId, sourceId: id, name: item?.nameFr ?? id, result: "failed", message: String((e as Error).message ?? e).slice(0, 300) });
        }
      }
    } catch (e) {
      await ctx.runMutation(internal.importer._finish, { jobId, failed: true, message: String((e as Error).message ?? e).slice(0, 300) });
      return;
    }
    const rest = sourceIds.slice(PER_STEP);
    if (rest.length) await ctx.scheduler.runAfter(0, internal.importer.step, { jobId, sourceIds: rest });
    else await ctx.runMutation(internal.importer._finish, { jobId, failed: false });
  },
});

export const _job = internalQuery({ args: { jobId: v.id("importJobs") }, handler: (ctx, { jobId }): Promise<Doc<"importJobs"> | null> => ctx.db.get(jobId) });

async function record(ctx: MutationCtx, jobId: Id<"importJobs">, e: { sourceId: string; name: string; result: "created" | "updated" | "skipped" | "failed"; message?: string }) {
  await ctx.db.insert("importLogs", { jobId, ...e });
  const j = await ctx.db.get(jobId);
  if (j) await ctx.db.patch(jobId, { done: j.done + 1, [e.result]: j[e.result] + 1 });
}
export const _log = internalMutation({
  args: { jobId: v.id("importJobs"), sourceId: v.string(), name: v.string(), result: v.union(v.literal("skipped"), v.literal("failed")), message: v.string() },
  handler: (ctx, { jobId, ...e }) => record(ctx, jobId, e),
});
export const _finish = internalMutation({
  args: { jobId: v.id("importJobs"), failed: v.boolean(), message: v.optional(v.string()) },
  handler: async (ctx, { jobId, failed, message }) => {
    if (message) await ctx.db.insert("importLogs", { jobId, sourceId: "-", name: "Importation", result: "failed", message });
    await ctx.db.patch(jobId, { status: failed ? "failed" : "done", finishedAt: Date.now() });
  },
});

/** Creates the product, or applies the chosen parts to the existing one. */
export const apply = internalMutation({
  args: { jobId: v.id("importJobs"), item: v.any(), prints: v.record(v.string(), v.string()), images: v.union(v.null(), v.array(vImage)) },
  handler: async (ctx, { jobId, item, prints, images }) => {
    const job = await ctx.db.get(jobId);
    if (!job) return;
    const i = item as Omit<SourceItem, "prints">;
    const now = Date.now();
    const mapping = await ctx.db.query("sourceMappings").withIndex("by_source", (q) => q.eq("sourceId", i.sourceId)).first();
    const product = mapping ? await ctx.db.get(mapping.productId) : null;

    let brandId: Id<"brands"> | undefined;
    if (i.brand) {
      const slug = slugify(i.brand);
      const found = await ctx.db.query("brands").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
      const last = found ? null : await ctx.db.query("brands").withIndex("by_order").order("desc").first();
      brandId = found?._id ?? (await ctx.db.insert("brands", { name: i.brand, slug, isActive: true, isFeatured: false, order: (last?.order ?? 0) + 1, updatedAt: now }));
    }
    const category =
      (await ctx.db.query("categories").withIndex("by_slug", (q) => q.eq("slug", i.categorySlug)).first()) ??
      (await ctx.db.query("categories").withIndex("by_order").first());
    if (!category) throw new ConvexError("Aucune catégorie : lancez seed:init.");

    const totals = i.variants.length ? variantTotals(i.variants) : { price: i.price, oldPrice: i.oldPrice, stock: i.stock };
    const part: Record<SyncGroup, Partial<Doc<"products">>> = {
      info: { nameFr: i.nameFr, nameAr: i.nameAr, brandId, specs: i.specs, warrantyFr: i.warranty, warrantyAr: i.warranty, faqs: i.faqs },
      descriptions: { descriptionFr: i.descriptionFr, descriptionAr: i.descriptionAr },
      prices: { price: roundMoney(totals.price), oldPrice: totals.oldPrice, variants: i.variants.length ? i.variants : undefined },
      images: images ? { images } : {},
      stock: { stock: totals.stock },
      seo: { seo: Object.fromEntries(Object.entries(i.seo).filter(([, x]) => (Array.isArray(x) ? x.length : x))) as Doc<"products">["seo"] },
    };
    const state = i.available ? ("linked" as const) : ("unavailable" as const);

    if (!product) {
      const unique = async (base: string, index: "by_slug" | "by_sku") => {
        for (let n = 1; n < 100; n++) {
          const c = n === 1 ? base : `${base}-${n}`;
          if (!(await ctx.db.query("products").withIndex(index, (q) => q.eq(index === "by_slug" ? "slug" : "sku", c)).first())) return c;
        }
        return `${base}-${now.toString(36)}`;
      };
      const ready = job.publish && !!images?.length && totals.price > 0 && totals.stock > 0;
      const base = {
        ...(Object.assign({}, ...SYNC_GROUPS.map((g) => part[g])) as Doc<"products">),
        slug: await unique(slugify(i.nameFr), "by_slug"),
        sku: await unique((i.sku ?? `ES-${i.sourceId.slice(-8)}`).toUpperCase(), "by_sku"),
        categoryId: category._id,
        minStockAlert: 3,
        isFeatured: false,
        isBestSeller: false,
        status: ready ? ("published" as const) : ("draft" as const),
        salesCount: 0,
        viewCount: 0,
        sourceId: i.sourceId,
        sourceUrl: i.url,
        sourceSyncedAt: now,
        reviewNotes: i.notes,
        updatedAt: now,
      };
      const searchText = buildProductSearchText(base, i.brand, [category.nameFr, category.nameAr]);
      const productId = await ctx.db.insert("products", { ...base, searchText });
      await logStock(ctx, { productId, delta: totals.stock, stockAfter: totals.stock, reason: "import", note: "Import Electro Darna" });
      if (mapping) await ctx.db.delete(mapping._id);
      await ctx.db.insert("sourceMappings", { sourceId: i.sourceId, sourceSlug: i.slug, sourceUrl: i.url, productId, applied: prints, state, sourceUpdatedAt: i.updatedAt, lastSeenAt: now });
      return record(ctx, jobId, { sourceId: i.sourceId, name: i.nameFr, result: "created", message: i.notes.length ? `${i.notes.length} point(s) à vérifier` : undefined });
    }

    const locked = new Set(product.lockedGroups ?? []);
    const changed = job.groups.filter((g) => mapping!.applied[g] !== prints[g] && (g !== "images" || images));
    const todo = changed.filter((g) => job.force || !locked.has(g));
    const held = changed.filter((g) => !todo.includes(g));
    if (!todo.length) {
      await ctx.db.patch(mapping!._id, { state, lastSeenAt: now });
      return record(ctx, jobId, { sourceId: i.sourceId, name: product.nameFr, result: "skipped", message: held.length ? `Modifié à la main, conservé : ${held.join(", ")}` : "Déjà à jour" });
    }
    const patch: Partial<Doc<"products">> = Object.assign({}, ...todo.map((g) => part[g]));
    // Variant stock belongs to "stock", variant prices to "prices".
    if (product.variants?.length || i.variants.length) {
      const before = new Map((product.variants ?? []).map((x) => [x.id, x]));
      if (todo.includes("prices")) patch.variants = i.variants.length ? i.variants.map((x) => ({ ...x, stock: todo.includes("stock") ? x.stock : (before.get(x.id)?.stock ?? x.stock), labelAr: before.get(x.id)?.labelAr ?? x.labelAr })) : undefined;
      else if (todo.includes("stock") && product.variants) patch.variants = product.variants.map((x) => ({ ...x, stock: i.variants.find((n) => n.id === x.id)?.stock ?? 0 }));
      if (patch.variants?.length) {
        const t = variantTotals(patch.variants);
        patch.stock = t.stock;
        if (todo.includes("prices")) patch.price = roundMoney(t.price);
      }
    }
    if (patch.price !== undefined && !(patch.price > 0)) throw new ConvexError("Prix source invalide : prix conservé.");
    const next = { ...product, ...patch };
    await ctx.db.patch(product._id, { ...patch, searchText: buildProductSearchText(next, i.brand, [category.nameFr, category.nameAr]), lockedGroups: job.force ? [...locked].filter((g) => !todo.includes(g)) : product.lockedGroups, reviewNotes: i.notes, sourceUrl: i.url, sourceSyncedAt: now, updatedAt: now });
    if (patch.stock !== undefined && patch.stock !== product.stock) await logStock(ctx, { productId: product._id, delta: patch.stock - product.stock, stockAfter: patch.stock, reason: "sync", note: "Synchro Electro Darna" });
    if (patch.images) {
      const kept = new Set(patch.images.map((x) => x.publicId));
      const gone = product.images.map((x) => x.publicId).filter((x) => !kept.has(x));
      if (gone.length) await ctx.scheduler.runAfter(0, internal.cloudinary.destroyMany, { publicIds: gone });
    }
    const applied = { ...mapping!.applied };
    for (const g of todo) applied[g] = prints[g];
    await ctx.db.patch(mapping!._id, { applied, state, sourceSlug: i.slug, sourceUrl: i.url, sourceUpdatedAt: i.updatedAt, lastSeenAt: now });
    return record(ctx, jobId, { sourceId: i.sourceId, name: product.nameFr, result: "updated", message: `Mis à jour : ${todo.join(", ")}${held.length ? ` · conservé : ${held.join(", ")}` : ""}` });
  },
});

/** Admin: forget the hand-edit protection of some parts, or protect them. */
export const setLocks = mutation({
  args: { productId: v.id("products"), groups: v.array(vSyncGroup) },
  handler: async (ctx, { productId, groups }) => {
    await requirePermission(ctx, "catalog");
    await ctx.db.patch(productId, { lockedGroups: groups.length ? groups : undefined, updatedAt: Date.now() });
  },
});

export const clearNotes = mutation({
  args: { productId: v.id("products") },
  handler: async (ctx, { productId }) => {
    await requirePermission(ctx, "catalog");
    await ctx.db.patch(productId, { reviewNotes: undefined });
  },
});

/** Cron: availability only, and only when it changed upstream. A source error changes nothing. */
export const refreshStock = internalAction({
  args: {},
  handler: async (ctx): Promise<{ changed: number }> => {
    if (!process.env.SOURCE_CONVEX_URL) return { changed: 0 };
    const items = await fetchSource();
    let changed = 0;
    const levels = items.map((i) => ({ sourceId: i.sourceId, print: i.prints.stock, available: i.available, stock: i.stock, tracked: i.stockTracked, variants: i.variants.map((x) => ({ id: x.id, stock: x.stock })) }));
    for (let n = 0; n < levels.length; n += 100) changed += await ctx.runMutation(internal.importer._stock, { levels: levels.slice(n, n + 100), seen: n === 0 ? levels.map((l) => l.sourceId) : undefined });
    return { changed };
  },
});

export const _stock = internalMutation({
  args: {
    levels: v.array(v.object({ sourceId: v.string(), print: v.string(), available: v.boolean(), stock: v.number(), tracked: v.boolean(), variants: v.array(v.object({ id: v.string(), stock: v.number() })) })),
    seen: v.optional(v.array(v.string())),
  },
  handler: async (ctx, { levels, seen }) => {
    const now = Date.now();
    let changed = 0;
    const zero = async (p: Doc<"products">, note: string) => {
      if (p.lockedGroups?.includes("stock") || p.stock === 0) return;
      await ctx.db.patch(p._id, { stock: 0, variants: p.variants?.map((x) => ({ ...x, stock: 0 })), sourceSyncedAt: now });
      await logStock(ctx, { productId: p._id, delta: -p.stock, stockAfter: 0, reason: "sync", note });
      changed++;
    };
    if (seen) {
      const all = new Set(seen);
      for (const m of await ctx.db.query("sourceMappings").collect()) {
        if (all.has(m.sourceId) || m.state === "missing") continue;
        await ctx.db.patch(m._id, { state: "missing" });
        const p = await ctx.db.get(m.productId);
        if (p) {
          await zero(p, "Supprimé chez Electro Darna");
          await ctx.db.insert("adminNotifications", { kind: "stock", title: `Supprimé chez Electro Darna : ${p.nameFr}`, link: `/admin/products/${p._id}`, isRead: false });
        }
      }
    }
    for (const l of levels) {
      const m = await ctx.db.query("sourceMappings").withIndex("by_source", (q) => q.eq("sourceId", l.sourceId)).first();
      if (!m) continue;
      const state = l.available ? ("linked" as const) : ("unavailable" as const);
      if (m.applied.stock === l.print && m.state === state) continue;
      const p = await ctx.db.get(m.productId);
      if (p && !l.available) await zero(p, "Indisponible chez Electro Darna");
      else if (p && !p.lockedGroups?.includes("stock")) {
        const variants = p.variants?.map((x) => ({ ...x, stock: l.variants.find((n) => n.id === x.id)?.stock ?? x.stock }));
        const stock = variants ? variants.reduce((s, x) => s + x.stock, 0) : l.stock;
        if (stock !== p.stock) {
          await ctx.db.patch(p._id, { stock, variants, sourceSyncedAt: now });
          await logStock(ctx, { productId: p._id, delta: stock - p.stock, stockAfter: stock, reason: "sync", note: "Synchro Electro Darna" });
          changed++;
        }
      }
      await ctx.db.patch(m._id, { state, applied: { ...m.applied, stock: l.print }, lastSeenAt: now });
    }
    return changed;
  },
});
