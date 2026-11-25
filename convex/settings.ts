import { v, ConvexError } from "convex/values";
import { query, mutation } from "./_generated/server";
import { getStaffUser, requirePermission, roleCan } from "./lib/permissions";
import { DEFAULT_SETTINGS, loadSettings } from "./lib/settings";
import { vImage, vTheme } from "./lib/validators";
import { isValidTheme } from "./lib/theme";
import { cleanupReplacedImages } from "./lib/images";

/** Public store settings. Internal fields (notification e-mail) are stripped. */
export const getPublic = query({
  args: {},
  handler: async (ctx) => {
    const s = await loadSettings(ctx);
    const { notifyEmail, ...rest } = s;
    void notifyEmail;
    return rest;
  },
});

export const adminGet = query({
  args: {},
  handler: async (ctx) => {
    const user = await getStaffUser(ctx);
    if (!user || !(["content", "seo", "settings"] as const).some((p) => roleCan(user.role, p))) throw new ConvexError({ code: "FORBIDDEN", message: "Accès refusé." });
    return loadSettings(ctx);
  },
});

const vLang = v.union(v.literal("fr"), v.literal("ar"));

export const update = mutation({
  args: {
    storeName: v.string(),
    logo: v.optional(vImage),
    favicon: v.optional(vImage),
    phone: v.optional(v.string()),
    whatsapp: v.optional(v.string()),
    email: v.optional(v.string()),
    addressFr: v.optional(v.string()),
    addressAr: v.optional(v.string()),
    city: v.optional(v.string()),
    social: v.object({
      facebook: v.optional(v.string()),
      instagram: v.optional(v.string()),
      tiktok: v.optional(v.string()),
      youtube: v.optional(v.string()),
      x: v.optional(v.string()),
    }),
    currency: v.string(),
    defaultLanguage: vLang,
    availableLanguages: v.array(vLang),
    deliveryFee: v.number(),
    freeDeliveryThreshold: v.optional(v.number()),
    minOrderAmount: v.optional(v.number()),
    deliveryDelayFr: v.optional(v.string()),
    deliveryDelayAr: v.optional(v.string()),
    announcement: v.object({
      enabled: v.boolean(),
      textFr: v.optional(v.string()),
      textAr: v.optional(v.string()),
      link: v.optional(v.string()),
    }),
    businessHoursFr: v.optional(v.string()),
    businessHoursAr: v.optional(v.string()),
    notifyEmail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePermission(ctx, "settings");
    if (args.deliveryFee < 0) throw new Error("Frais de livraison invalides.");
    const availableLanguages = args.availableLanguages.length ? args.availableLanguages : ["fr" as const];
    const existing = await ctx.db
      .query("storeSettings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    const data = { ...args, availableLanguages, updatedAt: Date.now() };
    if (existing) {
      await ctx.db.patch(existing._id, data);
      await cleanupReplacedImages(ctx, [existing.logo, existing.favicon], [args.logo, args.favicon]);
    } else {
      await ctx.db.insert("storeSettings", { ...DEFAULT_SETTINGS, ...data, key: "main" });
    }
  },
});

export const updateSeo = mutation({
  args: {
    siteTitleFr: v.optional(v.string()),
    siteTitleAr: v.optional(v.string()),
    siteDescriptionFr: v.optional(v.string()),
    siteDescriptionAr: v.optional(v.string()),
    keywords: v.optional(v.array(v.string())),
    ogImage: v.optional(vImage),
    canonicalBase: v.optional(v.string()),
    robotsIndex: v.boolean(),
    robotsFollow: v.boolean(),
    twitterHandle: v.optional(v.string()),
  },
  handler: async (ctx, seo) => {
    await requirePermission(ctx, "seo");
    const existing = await ctx.db
      .query("storeSettings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { seo, updatedAt: Date.now() });
      await cleanupReplacedImages(ctx, [existing.seo.ogImage], [seo.ogImage]);
    } else {
      await ctx.db.insert("storeSettings", { ...DEFAULT_SETTINGS, seo, updatedAt: Date.now() });
    }
  },
});

/** Admin → Apparence. */
export const updateTheme = mutation({
  args: { theme: vTheme },
  handler: async (ctx, { theme }) => {
    await requirePermission(ctx, "settings");
    if (!isValidTheme(theme)) throw new ConvexError({ code: "INVALID", message: "Thème invalide." });
    const existing = await ctx.db
      .query("storeSettings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    if (existing) await ctx.db.patch(existing._id, { theme, updatedAt: Date.now() });
    else await ctx.db.insert("storeSettings", { ...DEFAULT_SETTINGS, theme, updatedAt: Date.now() });
  },
});

const ID = { ga4Id: /^G-[A-Z0-9]{6,14}$/, gtmId: /^GTM-[A-Z0-9]{5,10}$/, metaPixelId: /^\d{10,20}$/, googleVerification: /^[\w-]{20,100}$/, bingVerification: /^[\w-]{16,64}$/ } as const;

/** Public measurement IDs. Their format is checked: they are written into the pages. */
export const updateIntegrations = mutation({
  args: { ga4Id: v.optional(v.string()), gtmId: v.optional(v.string()), metaPixelId: v.optional(v.string()), googleVerification: v.optional(v.string()), bingVerification: v.optional(v.string()), robotsExtra: v.array(v.string()) },
  handler: async (ctx, { robotsExtra, ...ids }) => {
    await requirePermission(ctx, "seo");
    const integrations: Record<string, string> = {};
    for (const [k, re] of Object.entries(ID)) {
      const value = ids[k as keyof typeof ID]?.trim();
      if (!value) continue;
      if (!re.test(value)) throw new ConvexError({ code: "INVALID", message: `Identifiant invalide : ${k}` });
      integrations[k] = value;
    }
    if (integrations.ga4Id && integrations.gtmId) throw new ConvexError({ code: "INVALID", message: "Indiquez GA4 ou Tag Manager, pas les deux : les visites seraient comptées deux fois." });
    const paths = robotsExtra.map((p) => p.trim()).filter(Boolean);
    if (paths.some((p) => !/^\/[\w\-/*?=]{2,100}$/.test(p) || /^\/(fr|ar)\/?\*?$/.test(p))) throw new ConvexError({ code: "INVALID", message: "Chemin robots.txt invalide ou trop large." });
    const doc = await ctx.db.query("storeSettings").withIndex("by_key", (q) => q.eq("key", "main")).unique();
    if (!doc) throw new ConvexError({ code: "NOT_FOUND", message: "Paramètres introuvables." });
    await ctx.db.patch(doc._id, { integrations, robotsExtra: paths, updatedAt: Date.now() });
  },
});
