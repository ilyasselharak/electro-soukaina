"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import type { Id } from "@convex/_generated/dataModel";
import { Check, Copy, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@convex/_generated/api";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { RequirePermission } from "@/components/admin/admin-shell";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/shared/field";
import { useAdminMutation } from "@/hooks/use-admin-mutation";

const FIELDS: [string, string, boolean][] = [
  ["nameFr", "Nom (FR)", false], ["nameAr", "Nom (AR)", true], ["shortDescriptionFr", "Description courte (FR)", false], ["shortDescriptionAr", "Description courte (AR)", true],
  ["descriptionFr", "Description (FR)", false], ["descriptionAr", "Description (AR)", true], ["seoTitleFr", "Titre SEO (FR)", false], ["seoTitleAr", "Titre SEO (AR)", true],
  ["seoDescriptionFr", "Méta-description (FR)", false], ["seoDescriptionAr", "Méta-description (AR)", true], ["darija", "Expressions darija (séparées par des virgules)", true],
];
const LABEL = Object.fromEntries(FIELDS.map(([k, l]) => [k, l]));

function Create() {
  const products = useQuery(api.seoTools.checklist);
  const [id, setId] = useState<Id<"products"> | "">("");
  const [f, setF] = useState<Record<string, string>>({});
  const p = useQuery(api.seoTools.productSeo, id ? { id } : "skip");
  const create = useAdminMutation(api.seoTools.createDraft, { success: "Brouillon envoyé pour validation", revalidate: false });
  const prompt = p ? `Rédige pour une boutique marocaine d'électroménager, en français et en arabe naturel, SANS inventer aucune caractéristique, prix, garantie ni avis. N'utilise que ces données :\nNom : ${p.nameFr}\nDescription : ${p.descriptionFr}\n\nDonne : nom FR et AR, description courte FR et AR, description FR et AR, titre SEO (≤ 60) FR et AR, méta-description (140–160) FR et AR, 5 expressions de recherche en darija.` : "";
  return (
    <Panel title="Nouveau brouillon" description="Écrivez le texte, ou copiez la consigne dans votre assistant IA puis collez sa réponse ici. Aucun service IA n'est connecté au site.">
      <Field label="Produit"><select className={inputClass} value={id} onChange={(e) => { setId(e.target.value as Id<"products">); setF({}); }}><option value="">Choisir…</option>{products?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
      {p && (
        <>
          <Button size="sm" variant="outline" className="my-4" onClick={() => navigator.clipboard.writeText(prompt).then(() => toast.success("Consigne copiée"))}><Copy className="size-4" /> Copier la consigne</Button>
          <div className="grid gap-3 md:grid-cols-2">{FIELDS.map(([k, l, rtl]) => <Field key={k} label={l}><textarea rows={/^description/.test(k) ? 5 : 2} dir={rtl ? "rtl" : "ltr"} className={`${inputClass} h-auto py-2`} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>)}</div>
          <Button className="mt-4" disabled={create.pending} onClick={async () => { if (id && (await create.run({ productId: id, fields: f }))) { setF({}); setId(""); } }}>Envoyer pour validation</Button>
        </>
      )}
    </Panel>
  );
}
function Review() {
  const list = useQuery(api.seoTools.drafts, { status: "pending" });
  const review = useAdminMutation(api.seoTools.reviewDraft, { success: "Enregistré" });
  return (
    <Panel title={`À valider (${list?.length ?? "…"})`} description="Rien n'est publié sans cette validation. Comparez avec le texte actuel.">
      {list?.length === 0 && <p className="text-sm text-muted-foreground">Aucun brouillon en attente.</p>}
      <ul className="space-y-5">{list?.map((d) => (
        <li key={d._id} className="rounded-xl border p-4">
          <p className="font-semibold">{d.product?.nameFr ?? "Produit supprimé"}</p>
          {d.warnings.map((w) => <p key={w} className="mt-1 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900">{w}</p>)}
          <dl className="mt-3 space-y-3 text-sm">{Object.entries(d.fields).map(([k, value]) => (
            <div key={k} className="grid gap-2 md:grid-cols-2"><div className="rounded-lg bg-secondary/60 p-2"><dt className="text-xs text-muted-foreground">{LABEL[k]} — actuel</dt><dd dir="auto" className="whitespace-pre-line">{(d.product as Record<string, string> | null)?.[k] || "—"}</dd></div><div className="rounded-lg bg-emerald-50 p-2"><dt className="text-xs text-muted-foreground">Proposé</dt><dd dir="auto" className="whitespace-pre-line">{value}</dd></div></div>
          ))}</dl>
          <div className="mt-3 flex gap-2"><Button size="sm" disabled={review.pending} onClick={() => review.run({ id: d._id, approve: true })}><Check className="size-4" /> Approuver</Button><Button size="sm" variant="outline" disabled={review.pending} onClick={() => review.run({ id: d._id, approve: false })}><X className="size-4" /> Refuser</Button></div>
        </li>
      ))}</ul>
    </Panel>
  );
}
export default function Page() {
  return <RequirePermission perm="seo"><PageHeader title="Contenu assisté" description="Brouillons à relire : les nombres et références absents de la fiche sont signalés." /><div className="space-y-6"><Review /><Create /></div></RequirePermission>;
}
