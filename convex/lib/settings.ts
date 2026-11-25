import type { QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

export type StoreSettings = Omit<Doc<"storeSettings">, "_id" | "_creationTime">;

export const DEFAULT_SETTINGS: StoreSettings = {
  key: "main",
  storeName: "Electro Soukaina",
  phone: undefined,
  whatsapp: undefined,
  email: undefined,
  addressFr: undefined,
  addressAr: undefined,
  city: undefined,
  social: {},
  currency: "MAD",
  defaultLanguage: "fr",
  availableLanguages: ["fr", "ar"],
  // To set before opening: 0 until the owner confirms the delivery price.
  deliveryFee: 0,
  freeDeliveryThreshold: undefined,
  minOrderAmount: undefined,
  deliveryDelayFr: undefined,
  deliveryDelayAr: undefined,
  announcement: {
    enabled: true,
    textFr: "Paiement à la livraison partout au Maroc",
    textAr: "الدفع عند الاستلام في جميع أنحاء المغرب",
  },
  businessHoursFr: undefined,
  businessHoursAr: undefined,
  seo: {
    siteTitleFr: "Electro Soukaina — Électroménager et électronique au Maroc",
    siteTitleAr: "إلكترو سكينة — الأجهزة المنزلية والإلكترونيات في المغرب",
    siteDescriptionFr:
      "Réfrigérateurs, machines à laver, téléviseurs, climatiseurs et petit électroménager. Livraison partout au Maroc et paiement à la livraison.",
    siteDescriptionAr:
      "ثلاجات، غسالات، تلفزيونات، مكيفات وأجهزة منزلية صغيرة. توصيل لجميع مدن المغرب والدفع عند الاستلام.",
    keywords: ["électroménager", "Maroc", "réfrigérateur", "machine à laver", "téléviseur", "climatiseur"],
    robotsIndex: true,
    robotsFollow: true,
  },
  updatedAt: 0,
};

export async function loadSettings(ctx: QueryCtx): Promise<StoreSettings> {
  const doc = await ctx.db
    .query("storeSettings")
    .withIndex("by_key", (q) => q.eq("key", "main"))
    .unique();
  if (!doc) return DEFAULT_SETTINGS;
  const { _id, _creationTime, ...rest } = doc;
  void _id;
  void _creationTime;
  return rest;
}

export function computeDeliveryFee(settings: StoreSettings, subtotalAfterDiscount: number) {
  if (
    settings.freeDeliveryThreshold !== undefined &&
    settings.freeDeliveryThreshold > 0 &&
    subtotalAfterDiscount >= settings.freeDeliveryThreshold
  ) {
    return 0;
  }
  return settings.deliveryFee;
}
