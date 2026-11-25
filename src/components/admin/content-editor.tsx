"use client";

import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Field, inputClass } from "@/components/shared/field";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { SingleImageUpload } from "./image-uploader";
import { SeoFields, cleanSeo, type SeoValue } from "./seo-fields";
import type { ImageAsset } from "@/lib/cloudinary";

export type ContentValue = { slug: string; titleFr: string; titleAr: string; excerptFr?: string; excerptAr?: string; bodyFr: string; bodyAr: string; image?: ImageAsset; seo?: SeoValue; isPublished: boolean };
export const EMPTY_CONTENT: ContentValue = { slug: "", titleFr: "", titleAr: "", bodyFr: "", bodyAr: "", isPublished: false };

/** Shared editor for pages and blog posts. */
export function ContentEditor({ initial, blog, base, pending, onSave, onCancel }: { initial: ContentValue; blog?: boolean; base: string; pending: boolean; onSave: (v: ContentValue) => void; onCancel: () => void }) {
  const [f, setF] = useState(initial);
  const set = (p: Partial<ContentValue>) => setF((s) => ({ ...s, ...p }));
  const area = `${inputClass} h-auto py-2`;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Titre (FR)"><input className={inputClass} value={f.titleFr} onChange={(e) => set({ titleFr: e.target.value })} /></Field>
        <Field label="Titre (AR)"><input className={inputClass} dir="rtl" value={f.titleAr} onChange={(e) => set({ titleAr: e.target.value })} /></Field>
        <Field label="Adresse" hint="Vide : créée à partir du titre."><input className={inputClass} value={f.slug} onChange={(e) => set({ slug: e.target.value })} /></Field>
        <label className="flex items-center justify-between rounded-xl border p-3 text-sm font-medium">Publié <Switch checked={f.isPublished} onCheckedChange={(isPublished) => set({ isPublished })} /></label>
        {blog && <><Field label="Résumé (FR)"><textarea rows={2} className={area} value={f.excerptFr ?? ""} onChange={(e) => set({ excerptFr: e.target.value })} /></Field><Field label="Résumé (AR)"><textarea rows={2} dir="rtl" className={area} value={f.excerptAr ?? ""} onChange={(e) => set({ excerptAr: e.target.value })} /></Field></>}
        <Field label="Texte (FR)" hint="## Titre, - liste, **gras**"><textarea rows={14} className={area} value={f.bodyFr} onChange={(e) => set({ bodyFr: e.target.value })} /></Field>
        <Field label="Texte (AR)"><textarea rows={14} dir="rtl" className={area} value={f.bodyAr} onChange={(e) => set({ bodyAr: e.target.value })} /></Field>
      </div>
      {blog && <div className="max-w-sm"><Field label="Image"><SingleImageUpload folder="banners" value={f.image} onChange={(image) => set({ image })} /></Field></div>}
      <SeoFields value={f.seo} onChange={(seo) => set({ seo })} previewUrl={`/fr/${base}/${f.slug}`} fallbackTitle={f.titleFr} fallbackDescription={f.excerptFr} />
      <div className="flex gap-2"><Button disabled={pending} onClick={() => onSave({ ...f, seo: cleanSeo(f.seo) })}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Enregistrer</Button><Button variant="ghost" onClick={onCancel}>Fermer</Button></div>
    </div>
  );
}
