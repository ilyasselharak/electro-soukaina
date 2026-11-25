import { slugify } from "./utils";
import type { SyncGroup } from "./validators";

// Reads Electro Darna's public catalog query (the one its own storefront uses) and
// turns each product into this store's shape. Nothing is invented: what is missing
// or doubtful becomes a review note for the admin.

export type SourceItem = {
  sourceId: string;
  slug: string;
  url: string;
  nameFr: string;
  nameAr: string;
  brand?: string;
  sourceCategory: string;
  categorySlug: string;
  descriptionFr: string;
  descriptionAr: string;
  specs: { labelFr: string; labelAr: string; valueFr: string; valueAr: string }[];
  faqs: { qFr: string; aFr: string; qAr: string; aAr: string }[];
  warranty?: string;
  price: number;
  oldPrice?: number;
  sku?: string;
  stock: number;
  stockTracked: boolean;
  available: boolean;
  variants: { id: string; labelFr: string; labelAr: string; price: number; stock: number }[];
  images: { url: string; alt: string }[];
  seo: { titleFr?: string; titleAr?: string; descriptionFr?: string; descriptionAr?: string; keywords?: string[] };
  notes: string[];
  updatedAt: number;
  prints: Record<SyncGroup, string>;
};

type Raw = {
  _id: string; name: string; nameAr?: string; slug: string; brandName?: string; category?: string; price: number; compareAtPrice?: number;
  description?: string; descriptionAr?: string; warranty?: string; sku?: string; stock?: number; inStock?: boolean; isActive: boolean;
  hasMultipleSizes?: boolean; sizes?: { id: string; label: string; price: number; isActive?: boolean }[];
  options?: { id: string; name: string; price: number }[];
  imageUrls?: { url: string | null }[]; imageAlts?: string[]; faqs?: { question: string; answer: string }[];
  metaTitle?: string; metaDescription?: string; metaTitleAr?: string; metaDescriptionAr?: string; keywords?: string; updatedAt: number;
};

/** Stock given to a product the source says is available without counting it. */
export const UNTRACKED_STOCK = 10;

const BRANDING = /electro[\s-]?darna|إلكترو\s*دارنا|الكترو\s*دارنا/i;
const JUNK = /^\s*(quantité\b|diminuer la quantité|augmenter la quantité|mots-cl[ée]s seo)/i;
const PRICE_IN_TEXT = /\b\d[\d\s.,]*\s?(dh|mad|dirhams?)\b|\d[\d\s.,]*\s?درهم/i;
const BULLET = /^\s*(?:[*•–-]|\d+[.)])\s+/;

const LABELS_AR: Record<string, string> = {
  marque: "العلامة", modèle: "الموديل", modele: "الموديل", référence: "المرجع", reference: "المرجع", capacité: "السعة", puissance: "القوة", couleur: "اللون",
  coloris: "اللون", type: "النوع", dimensions: "القياسات", poids: "الوزن", tension: "التوتر", voltage: "التوتر", garantie: "الضمان", "classe énergétique": "فئة الطاقة",
  "taille d’écran": "حجم الشاشة", "taille d'écran": "حجم الشاشة", résolution: "الدقة", matériau: "المادة", commande: "التحكم", installation: "التركيب",
};

const RULES: [RegExp, string][] = [
  [/cong[ée]lat/i, "congelateurs"],
  [/machine [àa] laver|lave[- ]linge|ecobubble|\bww\d|alaska 9\s?kg/i, "machines-a-laver"],
  [/lave[- ]vaisselle/i, "lave-vaisselle"],
  [/r[ée]fr[ie]g|refregir|mini ?bar|glaci[èe]re|\bdp ?\d{3}|no[- ]?frost/i, "refrigerateurs"],
  [/aspirateur/i, "aspirateurs"],
  [/chauffe[- ]?eau/i, "chauffe-eau"],
  [/ventilateur|air cooler|rafra[iî]chisseur/i, "ventilateurs"],
  [/\bfours?\b|cuisini|plaque de cuisson|hotte/i, "fours-et-cuisson"],
  [/mixeur|blender|robot|p[ée]trin|batteur|hachoir|moulin/i, "mixeurs-et-robots"],
];
const BY_SOURCE: Record<string, string> = {
  climatisation: "climatiseurs", televisions: "televiseurs", "chauffe-eau": "chauffe-eau", "four-cuisson": "fours-et-cuisson",
  "four-et-cuisson": "fours-et-cuisson", congelateur: "congelateurs", chauffage: "chauffage",
};

function categoryFor(name: string, source: string) {
  const key = slugify(source || "x");
  if (["televisions", "chauffe-eau", "chauffage", "congelateur"].includes(key)) return BY_SOURCE[key];
  for (const [re, slug] of RULES) if (re.test(name)) return slug;
  return BY_SOURCE[key] ?? "petit-electromenager";
}

/** Removes the source store's name, page leftovers and prices written in the text. */
function cleanText(text: string | undefined) {
  let touched = false;
  const out: string[] = [];
  for (const line of (text ?? "").replace(/\r/g, "").split("\n")) {
    if (JUNK.test(line)) { touched = true; continue; }
    if (BRANDING.test(line) || PRICE_IN_TEXT.test(line)) {
      touched = true;
      const kept = line.split(/(?<=[.!?؟])\s+/).filter((x) => !BRANDING.test(x) && !PRICE_IN_TEXT.test(x)).join(" ").trim();
      if (kept) out.push(kept);
      continue;
    }
    out.push(line);
  }
  return { text: out.join("\n").replace(/\n{3,}/g, "\n\n").trim(), touched };
}

/** "Label : value" lines become specifications; the rest stays as text. */
function splitSpecs(text: string) {
  const specs: SourceItem["specs"] = [];
  const seen = new Set<string>();
  const rest: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(BULLET, "").replace(/\*\*/g, "").trim();
    const m = line.match(/^([^:\t]{2,40}?)\s*(?:[:：]|\t)\s*(.{1,120})$/);
    const label = m?.[1].trim();
    if (m && label && label.split(/\s+/).length <= 5 && !/https?$/i.test(label) && specs.length < 40) {
      const key = label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        const value = m[2].trim().replace(/[.;]$/, "");
        specs.push({ labelFr: label, labelAr: LABELS_AR[key] ?? label, valueFr: value, valueAr: value });
      }
      continue;
    }
    rest.push(raw);
  }
  return specs.length >= 2 ? { specs, text: rest.join("\n").replace(/\n{3,}/g, "\n\n").trim() } : { specs: [], text };
}

function print(value: unknown) {
  const s = JSON.stringify(value);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${h.toString(36)}-${s.length.toString(36)}`;
}

const clean = (s: string | undefined) => {
  const t = s?.replace(/\s*[|–-]\s*electro\s?darna\s*$/i, "").trim();
  return t && !BRANDING.test(t) ? t : undefined;
};

export function mapSource(p: Raw, siteUrl: string): SourceItem {
  const notes: string[] = [];
  const name = p.name.replace(/\s+/g, " ").replace(/[\s,;–-]+$/u, "").trim();
  const fr = cleanText(p.description);
  const ar = cleanText(p.descriptionAr);
  if (fr.touched || ar.touched) notes.push("Texte source nettoyé (nom du magasin, prix ou résidu de page) : à relire.");
  const split = splitSpecs(fr.text);
  const translated = !!p.nameAr?.trim() && !!p.descriptionAr?.trim();
  if (!translated) notes.push("Arabe manquant : le nom et la description arabes sont à rédiger.");
  if (fr.text.length < 80) notes.push("Description très courte.");
  if (!p.brandName || p.brandName === "Unknown") notes.push("Marque inconnue.");
  if (!p.warranty?.trim()) notes.push("Garantie non renseignée par la source.");
  if (!p.sku?.trim()) notes.push("Référence fabricant absente : SKU interne attribué.");
  if (p.options?.length) notes.push(`Options source non importées : ${p.options.map((o) => o.name).join(", ")}.`);

  const tracked = typeof p.stock === "number";
  const available = p.isActive && p.inStock !== false && (!tracked || p.stock! > 0);
  const stock = !available ? 0 : tracked ? Math.max(0, Math.floor(p.stock!)) : UNTRACKED_STOCK;
  if (available && !tracked) notes.push(`Quantité non suivie par la source : stock mis à ${UNTRACKED_STOCK}, à vérifier.`);
  const sizes = p.hasMultipleSizes ? (p.sizes ?? []).filter((s) => s.isActive !== false && s.price > 0) : [];
  const variants = sizes.length > 1
    ? sizes.map((s) => ({ id: slugify(s.id || s.label), labelFr: s.label, labelAr: s.label, price: s.price, stock: available ? (tracked ? Math.floor(p.stock! / sizes.length) : UNTRACKED_STOCK) : 0 }))
    : [];
  if (variants.length && tracked) notes.push("Stock source réparti entre les variantes : à vérifier.");
  const price = variants.length ? Math.min(...variants.map((x) => x.price)) : (sizes[0]?.price ?? p.price);
  if (!(price > 0)) notes.push("Prix absent.");
  const oldPrice = !variants.length && p.compareAtPrice && p.compareAtPrice > price ? p.compareAtPrice : undefined;
  const images = (p.imageUrls ?? []).flatMap((i, n) => (i.url ? [{ url: i.url, alt: clean(p.imageAlts?.[n]) ?? name }] : [])).slice(0, 15);
  if (!images.length) notes.push("Aucune image.");

  const faqs = (p.faqs ?? [])
    .filter((f) => ![f.question, f.answer].some((x) => BRANDING.test(x) || PRICE_IN_TEXT.test(x)))
    .map((f) => (/[؀-ۿ]/.test(f.question) ? { qFr: "", aFr: "", qAr: f.question, aAr: f.answer } : { qFr: f.question, aFr: f.answer, qAr: "", aAr: "" }));
  const seo = {
    titleFr: clean(p.metaTitle), titleAr: clean(p.metaTitleAr), descriptionFr: clean(p.metaDescription), descriptionAr: clean(p.metaDescriptionAr),
    keywords: p.keywords?.split(",").map((k) => k.trim()).filter((k) => k && !BRANDING.test(k)).slice(0, 15),
  };
  const warranty = p.warranty?.trim() || undefined;
  const base = {
    sourceId: p._id, slug: p.slug, url: `${siteUrl}/fr/product/${p.slug}`,
    nameFr: name, nameAr: translated ? p.nameAr!.trim() : name,
    brand: p.brandName && p.brandName !== "Unknown" ? p.brandName.trim() : undefined,
    sourceCategory: p.category ?? "", categorySlug: categoryFor(name, p.category ?? ""),
    descriptionFr: split.text, descriptionAr: translated ? ar.text : split.text,
    specs: split.specs, faqs, warranty, price, oldPrice, sku: p.sku?.trim() || undefined, stock, stockTracked: tracked, available, variants, images, seo, notes, updatedAt: p.updatedAt,
  };
  return {
    ...base,
    prints: {
      info: print([base.nameFr, base.nameAr, base.brand, base.sourceCategory, base.specs, base.warranty, base.faqs]),
      descriptions: print([base.descriptionFr, base.descriptionAr]),
      prices: print([price, oldPrice, variants.map((x) => [x.id, x.price])]),
      images: print(images.map((i) => i.url)),
      stock: print([available, tracked ? p.stock : null]),
      seo: print(seo),
    },
  };
}

/** All source products, including hidden ones (to notice what is no longer sold). */
export async function fetchSource(): Promise<SourceItem[]> {
  const url = process.env.SOURCE_CONVEX_URL;
  if (!url) throw new Error("SOURCE_CONVEX_URL n'est pas configuré.");
  const site = (process.env.SOURCE_SITE_URL ?? "https://www.electrodarna.ma").replace(/\/$/, "");
  const res = await fetch(`${url.replace(/\/$/, "")}/api/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: "products:list", args: { activeOnly: false }, format: "json" }),
  });
  const data = (await res.json()) as { status: string; value?: Raw[]; errorMessage?: string };
  if (!res.ok || data.status !== "success" || !data.value) throw new Error(`Electro Darna : ${data.errorMessage ?? res.status}`);
  if (data.value.length === 0) throw new Error("Electro Darna a renvoyé un catalogue vide : rien n'a été modifié.");
  return data.value.map((p) => mapSource(p, site));
}

export const normalizeName = (s: string) => slugify(s).replace(/-/g, "");
