import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requirePermission } from "./lib/permissions";
import { vSeo } from "./lib/validators";
import { clean } from "./lib/utils";

/** Same fallbacks as the storefront: what Google would really see. */
const titleOf = (p: Doc<"products">) => clean(p.seo?.titleFr) ?? p.nameFr;

/**
 * Completeness check of every product. The score is an internal to-do help; it is
 * not Google's ranking and says nothing about positions.
 */
export const checklist = query({
  args: {},
  handler: async (ctx) => {
    await requirePermission(ctx, "seo");
    const products = (await ctx.db.query("products").collect()).filter((p) => p.status !== "archived");
    const count = (xs: string[]) => xs.reduce((m, x) => m.set(x.toLowerCase(), (m.get(x.toLowerCase()) ?? 0) + 1), new Map<string, number>());
    const titles = count(products.map(titleOf));
    const slugs = count(products.map((p) => p.slug));
    const rows = products.map((p) => {
      const s = p.seo ?? {};
      const t = titleOf(p);
      const checks: { id: string; label: string; ok: boolean; major: boolean }[] = [
        { id: "title", label: "Titre SEO français", ok: !!clean(s.titleFr), major: true },
        { id: "titleLength", label: "Titre entre 25 et 65 caractères", ok: t.length >= 25 && t.length <= 65, major: false },
        { id: "titleUnique", label: "Titre unique", ok: titles.get(t.toLowerCase()) === 1, major: true },
        { id: "description", label: "Méta-description française", ok: !!clean(s.descriptionFr), major: true },
        { id: "descriptionLength", label: "Méta-description entre 100 et 165 caractères", ok: !s.descriptionFr || (s.descriptionFr.length >= 100 && s.descriptionFr.length <= 165), major: false },
        { id: "titleAr", label: "Titre SEO arabe", ok: !!clean(s.titleAr), major: false },
        { id: "descriptionAr", label: "Méta-description arabe", ok: !!clean(s.descriptionAr), major: false },
        { id: "h1", label: "Nom (H1) en français et en arabe", ok: !!p.nameFr.trim() && !!p.nameAr.trim() && p.nameAr !== p.nameFr, major: true },
        { id: "text", label: "Description d'au moins 150 caractères", ok: p.descriptionFr.length >= 150 || p.specs.length >= 5, major: true },
        { id: "textAr", label: "Description arabe propre", ok: !!p.descriptionAr.trim() && p.descriptionAr !== p.descriptionFr, major: false },
        { id: "alt", label: "Texte alternatif sur chaque image", ok: p.images.length > 0 && p.images.every((i) => !!i.alt?.trim()), major: true },
        { id: "slug", label: "Adresse unique", ok: slugs.get(p.slug) === 1, major: true },
        { id: "canonical", label: "Canonique valide", ok: !s.canonicalUrl || /^https:\/\//.test(s.canonicalUrl), major: true },
        { id: "schema", label: "Données structurées complètes (nom, prix, image)", ok: !!p.nameFr && p.price > 0 && p.images.length > 0, major: true },
        { id: "focus", label: "Mot-clé principal", ok: !!clean(s.focusKeyword), major: false },
        { id: "index", label: "Indexation autorisée", ok: !s.noindex, major: false },
      ];
      const weight = (c: { major: boolean }) => (c.major ? 2 : 1);
      const score = Math.round((100 * checks.filter((c) => c.ok).reduce((n, c) => n + weight(c), 0)) / checks.reduce((n, c) => n + weight(c), 0));
      const missing = checks.filter((c) => !c.ok);
      return { id: p._id, name: p.nameFr, slug: p.slug, status: p.status, score, state: missing.some((c) => c.major) ? ("missing" as const) : missing.length ? ("improve" as const) : ("complete" as const), missing: missing.map((c) => ({ id: c.id, label: c.label, major: c.major })), notes: p.reviewNotes ?? [], hasSource: !!p.sourceId };
    });
    return rows.sort((a, b) => a.score - b.score);
  },
});

export const productSeo = query({
  args: { id: v.id("products") },
  handler: async (ctx, { id }) => {
    await requirePermission(ctx, "seo");
    const p = await ctx.db.get(id);
    return p && { id: p._id, nameFr: p.nameFr, nameAr: p.nameAr, slug: p.slug, descriptionFr: p.descriptionFr, descriptionAr: p.descriptionAr, images: p.images, seo: p.seo ?? {} };
  },
});

/** SEO managers change SEO texts and image descriptions only: never prices or stock. */
export const saveProductSeo = mutation({
  args: { id: v.id("products"), seo: vSeo, alts: v.array(v.string()) },
  handler: async (ctx, { id, seo, alts }) => {
    await requirePermission(ctx, "seo");
    const p = await ctx.db.get(id);
    if (!p) throw new ConvexError({ code: "NOT_FOUND", message: "Produit introuvable." });
    if (seo.canonicalUrl && !/^https:\/\//.test(seo.canonicalUrl)) throw new ConvexError({ code: "INVALID", message: "L'URL canonique doit commencer par https://" });
    await ctx.db.patch(id, {
      seo,
      images: p.images.map((img, n) => ({ ...img, alt: clean(alts[n])?.slice(0, 200) })),
      lockedGroups: p.sourceId ? [...new Set([...(p.lockedGroups ?? []), "seo" as const])] : p.lockedGroups,
      updatedAt: Date.now(),
    });
  },
});

// ── Redirects ──────────────────────────────────────────────

const normalize = (path: string) => {
  const p = `/${path.trim().replace(/^https?:\/\/[^/]+/i, "").replace(/^\/+/, "")}`.split(/[?#]/)[0].replace(/\/+$/, "");
  return p || "/";
};

export const redirects = query({
  args: {},
  handler: async (ctx) => {
    await requirePermission(ctx, "seo");
    return (await ctx.db.query("redirects").collect()).sort((a, b) => a.from.localeCompare(b.from));
  },
});

/** Public: active redirects, read by the proxy (cached). */
export const activeRedirects = query({
  args: {},
  handler: async (ctx) => (await ctx.db.query("redirects").collect()).filter((r) => r.isActive).map((r) => ({ from: r.from, to: r.to, code: r.code })),
});

export const saveRedirect = mutation({
  args: { id: v.optional(v.id("redirects")), from: v.string(), to: v.string(), code: v.union(v.literal(301), v.literal(302)), isActive: v.boolean() },
  handler: async (ctx, { id, ...r }) => {
    await requirePermission(ctx, "seo");
    const from = normalize(r.from);
    const external = /^https:\/\//i.test(r.to.trim());
    const to = external ? r.to.trim() : normalize(r.to);
    if (from === "/" || from.startsWith("/admin") || from.startsWith("/api") || from.startsWith("/_next")) throw new ConvexError({ code: "INVALID", message: "Cette adresse ne peut pas être redirigée." });
    if (from === to) throw new ConvexError({ code: "INVALID", message: "Les deux adresses sont identiques." });
    const same = await ctx.db.query("redirects").withIndex("by_from", (q) => q.eq("from", from)).first();
    if (same && same._id !== id) throw new ConvexError({ code: "INVALID", message: "Une redirection existe déjà pour cette adresse." });
    if (!external) {
      const next = await ctx.db.query("redirects").withIndex("by_from", (q) => q.eq("from", to)).first();
      if (next?.isActive && next._id !== id) throw new ConvexError({ code: "INVALID", message: "La destination est elle-même redirigée (chaîne) : indiquez l'adresse finale." });
    }
    if (id) await ctx.db.patch(id, { ...r, from, to });
    else await ctx.db.insert("redirects", { ...r, from, to, hits: 0 });
    return true;
  },
});

export const removeRedirect = mutation({
  args: { id: v.id("redirects") },
  handler: async (ctx, { id }) => {
    await requirePermission(ctx, "seo");
    await ctx.db.delete(id);
  },
});

// ── Assisted content (human approval required) ─────────────

const DRAFT_FIELDS = ["nameFr", "nameAr", "shortDescriptionFr", "shortDescriptionAr", "descriptionFr", "descriptionAr", "seoTitleFr", "seoTitleAr", "seoDescriptionFr", "seoDescriptionAr", "darija"] as const;

export const drafts = query({
  args: { status: v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected")) },
  handler: async (ctx, { status }) => {
    await requirePermission(ctx, "seo");
    const rows = await ctx.db.query("contentDrafts").withIndex("by_status", (q) => q.eq("status", status)).order("desc").take(100);
    return Promise.all(rows.map(async (r) => {
      const p = await ctx.db.get(r.productId);
      return { ...r, product: p && { nameFr: p.nameFr, nameAr: p.nameAr, shortDescriptionFr: p.shortDescriptionFr ?? "", shortDescriptionAr: p.shortDescriptionAr ?? "", descriptionFr: p.descriptionFr, descriptionAr: p.descriptionAr, seoTitleFr: p.seo?.titleFr ?? "", seoTitleAr: p.seo?.titleAr ?? "", seoDescriptionFr: p.seo?.descriptionFr ?? "", seoDescriptionAr: p.seo?.descriptionAr ?? "", darija: (p.seo?.darijaPhrases ?? []).join(", ") } };
    }));
  },
});

/** Numbers and model codes in a draft that the product's own data doesn't contain. */
function unknownFacts(p: Doc<"products">, text: string) {
  const known = [p.nameFr, p.nameAr, p.descriptionFr, p.descriptionAr, p.warrantyFr ?? "", p.sku, String(p.price), ...p.specs.map((s) => `${s.labelFr} ${s.valueFr}`), ...(p.variants ?? []).map((x) => `${x.labelFr} ${x.price}`)].join(" ").replace(/,/g, ".");
  const tokens = text.replace(/,/g, ".").match(/[A-Za-z]*\d[\dA-Za-z.-]*/g) ?? [];
  return [...new Set(tokens.map((x) => x.replace(/[.-]+$/, "")))].filter((x) => !known.toLowerCase().includes(x.toLowerCase()));
}

export const createDraft = mutation({
  args: { productId: v.id("products"), fields: v.record(v.string(), v.string()) },
  handler: async (ctx, { productId, fields }) => {
    await requirePermission(ctx, "seo");
    const p = await ctx.db.get(productId);
    if (!p) throw new ConvexError({ code: "NOT_FOUND", message: "Produit introuvable." });
    const kept = Object.fromEntries(Object.entries(fields).filter(([k, x]) => (DRAFT_FIELDS as readonly string[]).includes(k) && x.trim()).map(([k, x]) => [k, x.trim().slice(0, 20000)]));
    if (!Object.keys(kept).length) throw new ConvexError({ code: "INVALID", message: "Le brouillon est vide." });
    const unknown = unknownFacts(p, Object.values(kept).join(" "));
    const warnings = unknown.length ? [`À vérifier, absent de la fiche : ${unknown.slice(0, 12).join(", ")}`] : [];
    return ctx.db.insert("contentDrafts", { productId, fields: kept, origin: "manual", warnings, status: "pending", updatedAt: Date.now() });
  },
});

export const reviewDraft = mutation({
  args: { id: v.id("contentDrafts"), approve: v.boolean(), only: v.optional(v.array(v.string())) },
  handler: async (ctx, { id, approve, only }) => {
    const user = await requirePermission(ctx, "seo");
    const d = await ctx.db.get(id);
    if (!d || d.status !== "pending") throw new ConvexError({ code: "NOT_FOUND", message: "Brouillon introuvable." });
    if (approve) {
      const p = await ctx.db.get(d.productId);
      if (!p) throw new ConvexError({ code: "NOT_FOUND", message: "Produit introuvable." });
      const f = Object.fromEntries(Object.entries(d.fields).filter(([k]) => !only || only.includes(k)));
      const seo = { ...(p.seo ?? {}) };
      if (f.seoTitleFr) seo.titleFr = f.seoTitleFr;
      if (f.seoTitleAr) seo.titleAr = f.seoTitleAr;
      if (f.seoDescriptionFr) seo.descriptionFr = f.seoDescriptionFr;
      if (f.seoDescriptionAr) seo.descriptionAr = f.seoDescriptionAr;
      if (f.darija) seo.darijaPhrases = f.darija.split(",").map((x) => x.trim()).filter(Boolean);
      const locks = new Set(p.lockedGroups ?? []);
      if (f.nameFr || f.nameAr) locks.add("info");
      if (f.descriptionFr || f.descriptionAr || f.shortDescriptionFr || f.shortDescriptionAr) locks.add("descriptions");
      if (Object.keys(f).some((k) => k.startsWith("seo") || k === "darija")) locks.add("seo");
      await ctx.db.patch(p._id, {
        ...(f.nameFr ? { nameFr: f.nameFr } : {}), ...(f.nameAr ? { nameAr: f.nameAr } : {}),
        ...(f.shortDescriptionFr ? { shortDescriptionFr: f.shortDescriptionFr } : {}), ...(f.shortDescriptionAr ? { shortDescriptionAr: f.shortDescriptionAr } : {}),
        ...(f.descriptionFr ? { descriptionFr: f.descriptionFr } : {}), ...(f.descriptionAr ? { descriptionAr: f.descriptionAr } : {}),
        seo, lockedGroups: p.sourceId ? [...locks] : p.lockedGroups, updatedAt: Date.now(),
      });
    }
    await ctx.db.patch(id, { status: approve ? "approved" : "rejected", reviewedBy: user._id, updatedAt: Date.now() });
  },
});

