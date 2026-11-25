import { v, ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requirePermission } from "./lib/permissions";
import { vImage, vSeo } from "./lib/validators";
import { clean, requireText, slugify } from "./lib/utils";

// Editable pages, blog and menus.

export const page = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const p = await ctx.db.query("pages").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
    return p?.isPublished ? p : null;
  },
});
export const pages = query({
  args: {},
  handler: async (ctx) => {
    await requirePermission(ctx, "content");
    return (await ctx.db.query("pages").collect()).sort((a, b) => a.slug.localeCompare(b.slug));
  },
});
export const savePage = mutation({
  args: { id: v.optional(v.id("pages")), slug: v.string(), titleFr: v.string(), titleAr: v.string(), bodyFr: v.string(), bodyAr: v.string(), seo: v.optional(vSeo), isPublished: v.boolean() },
  handler: async (ctx, { id, ...p }) => {
    await requirePermission(ctx, "content");
    const slug = slugify(p.slug || p.titleFr);
    const other = await ctx.db.query("pages").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
    if (other && other._id !== id) throw new ConvexError({ code: "INVALID", message: "Cette adresse est déjà utilisée." });
    const data = { ...p, slug, titleFr: requireText(p.titleFr, "Titre (FR)", 200), titleAr: requireText(p.titleAr, "Titre (AR)", 200), updatedAt: Date.now() };
    if (id) await ctx.db.patch(id, data);
    else await ctx.db.insert("pages", data);
    return true;
  },
});
export const removePage = mutation({
  args: { id: v.id("pages") },
  handler: async (ctx, { id }) => {
    await requirePermission(ctx, "content");
    await ctx.db.delete(id);
  },
});

export const posts = query({
  args: {},
  handler: async (ctx) =>
    (await ctx.db.query("blogPosts").withIndex("by_published", (q) => q.eq("isPublished", true)).order("desc").take(60)).map((p) => ({ slug: p.slug, titleFr: p.titleFr, titleAr: p.titleAr, excerptFr: p.excerptFr, excerptAr: p.excerptAr, image: p.image ?? null, publishedAt: p.publishedAt ?? p._creationTime })),
});
export const post = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const p = await ctx.db.query("blogPosts").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
    return p?.isPublished ? p : null;
  },
});
export const adminPosts = query({
  args: {},
  handler: async (ctx) => {
    await requirePermission(ctx, "content");
    return ctx.db.query("blogPosts").order("desc").collect();
  },
});
export const savePost = mutation({
  args: { id: v.optional(v.id("blogPosts")), slug: v.string(), titleFr: v.string(), titleAr: v.string(), excerptFr: v.optional(v.string()), excerptAr: v.optional(v.string()), bodyFr: v.string(), bodyAr: v.string(), image: v.optional(vImage), seo: v.optional(vSeo), isPublished: v.boolean() },
  handler: async (ctx, { id, ...p }) => {
    await requirePermission(ctx, "content");
    const slug = slugify(p.slug || p.titleFr);
    const other = await ctx.db.query("blogPosts").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
    if (other && other._id !== id) throw new ConvexError({ code: "INVALID", message: "Cette adresse est déjà utilisée." });
    const before = id ? await ctx.db.get(id) : null;
    const data = { ...p, slug, titleFr: requireText(p.titleFr, "Titre (FR)", 200), titleAr: requireText(p.titleAr, "Titre (AR)", 200), excerptFr: clean(p.excerptFr), excerptAr: clean(p.excerptAr), publishedAt: before?.publishedAt ?? (p.isPublished ? Date.now() : undefined), updatedAt: Date.now() };
    if (id) await ctx.db.patch(id, data);
    else await ctx.db.insert("blogPosts", data);
    return true;
  },
});
export const removePost = mutation({
  args: { id: v.id("blogPosts") },
  handler: async (ctx, { id }) => {
    await requirePermission(ctx, "content");
    await ctx.db.delete(id);
  },
});

export const menus = query({
  args: {},
  handler: async (ctx) => (await ctx.db.query("navItems").collect()).filter((i) => i.isActive).sort((a, b) => a.order - b.order).map((i) => ({ menu: i.menu, labelFr: i.labelFr, labelAr: i.labelAr, href: i.href })),
});
export const adminMenus = query({
  args: {},
  handler: async (ctx) => {
    await requirePermission(ctx, "content");
    return (await ctx.db.query("navItems").collect()).sort((a, b) => a.menu.localeCompare(b.menu) || a.order - b.order);
  },
});
export const saveMenuItem = mutation({
  args: { id: v.optional(v.id("navItems")), menu: v.union(v.literal("header"), v.literal("footer")), labelFr: v.string(), labelAr: v.string(), href: v.string(), order: v.number(), isActive: v.boolean() },
  handler: async (ctx, { id, ...i }) => {
    await requirePermission(ctx, "content");
    const href = i.href.trim();
    if (!/^(\/(?!\/)|https:\/\/)/.test(href)) throw new ConvexError({ code: "INVALID", message: "Le lien doit commencer par / ou https://" });
    const data = { ...i, href, labelFr: requireText(i.labelFr, "Libellé (FR)", 60), labelAr: requireText(i.labelAr, "Libellé (AR)", 60) };
    if (id) await ctx.db.patch(id, data);
    else await ctx.db.insert("navItems", data);
    return true;
  },
});
export const removeMenuItem = mutation({
  args: { id: v.id("navItems") },
  handler: async (ctx, { id }) => {
    await requirePermission(ctx, "content");
    await ctx.db.delete(id);
  },
});

/** Published pages and posts, for the sitemap. */
export const sitemap = query({
  args: {},
  handler: async (ctx) => ({
    pages: (await ctx.db.query("pages").collect()).filter((p) => p.isPublished && !p.seo?.noindex).map((p) => ({ slug: p.slug, updatedAt: p.updatedAt })),
    posts: (await ctx.db.query("blogPosts").withIndex("by_published", (q) => q.eq("isPublished", true)).collect()).filter((p) => !p.seo?.noindex).map((p) => ({ slug: p.slug, updatedAt: p.updatedAt })),
  }),
});
