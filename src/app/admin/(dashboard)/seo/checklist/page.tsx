"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { Download, Loader2, Save, X } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { RequirePermission, useCan } from "@/components/admin/admin-shell";
import { SeoFields, cleanSeo, type SeoValue } from "@/components/admin/seo-fields";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { inputClass } from "@/components/shared/field";
import { useAdminMutation } from "@/hooks/use-admin-mutation";
import { downloadCsv } from "@/lib/csv";
import { cn } from "@/lib/utils";

const STATE = { complete: ["Complet", "bg-emerald-100 text-emerald-800"], improve: ["À améliorer", "bg-amber-100 text-amber-800"], missing: ["Informations manquantes", "bg-rose-100 text-rose-800"] } as const;

function Editor({ id, onClose }: { id: Id<"products">; onClose: () => void }) {
  const p = useQuery(api.seoTools.productSeo, { id });
  if (!p) return <Skeleton className="h-60" />;
  return <EditorForm key={p.id} p={p} onClose={onClose} />;
}
function EditorForm({ p, onClose }: { p: NonNullable<ReturnType<typeof useQuery<typeof api.seoTools.productSeo>>>; onClose: () => void }) {
  const [seo, setSeo] = useState<SeoValue>(p.seo);
  const [alts, setAlts] = useState(p.images.map((i) => i.alt ?? ""));
  const save = useAdminMutation(api.seoTools.saveProductSeo, { success: "SEO enregistré" });
  return (
    <Panel title={p.nameFr} actions={<Button variant="ghost" size="icon" onClick={onClose} aria-label="Fermer"><X className="size-4" /></Button>}>
      <SeoFields value={seo} onChange={setSeo} previewUrl={`/fr/product/${p.slug}`} fallbackTitle={p.nameFr} fallbackDescription={p.descriptionFr.slice(0, 155)} />
      <h3 className="mb-2 mt-6 text-sm font-semibold">Textes alternatifs des images</h3>
      <div className="grid gap-2 sm:grid-cols-2">{p.images.map((img, n) => <input key={img.publicId} className={inputClass} value={alts[n] ?? ""} onChange={(e) => setAlts((a) => a.map((x, k) => (k === n ? e.target.value : x)))} placeholder={`Image ${n + 1}`} aria-label={`Texte alternatif image ${n + 1}`} />)}</div>
      <Button className="mt-5" disabled={save.pending} onClick={async () => { await save.run({ id: p.id, seo: cleanSeo(seo) ?? {}, alts }); }}>{save.pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Enregistrer</Button>
    </Panel>
  );
}

function Inner() {
  const rows = useQuery(api.seoTools.checklist);
  const canCatalog = useCan("catalog");
  const [state, setState] = useState<"all" | keyof typeof STATE>("all");
  const [check, setCheck] = useState("");
  const [edit, setEdit] = useState<Id<"products"> | null>(null);
  const checks = useMemo(() => { const m = new Map<string, { label: string; n: number }>(); rows?.forEach((r) => r.missing.forEach((c) => m.set(c.id, { label: c.label, n: (m.get(c.id)?.n ?? 0) + 1 }))); return [...m].sort((a, b) => b[1].n - a[1].n); }, [rows]);
  if (!rows) return <Skeleton className="h-96 rounded-2xl" />;
  const list = rows.filter((r) => (state === "all" || r.state === state) && (!check || r.missing.some((c) => c.id === check)));
  const avg = rows.length ? Math.round(rows.reduce((s, r) => s + r.score, 0) / rows.length) : 0;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <Panel><p className="text-3xl font-bold tabular-nums">{avg}%</p><p className="text-xs text-muted-foreground">Complétude moyenne</p></Panel>
        {(Object.keys(STATE) as (keyof typeof STATE)[]).map((k) => <button key={k} type="button" onClick={() => setState(state === k ? "all" : k)} className={cn("rounded-2xl border bg-white p-5 text-start", state === k && "ring-2 ring-primary")}><p className="text-3xl font-bold tabular-nums">{rows.filter((r) => r.state === k).length}</p><p className="text-xs text-muted-foreground">{STATE[k][0]}</p></button>)}
      </div>
      <p className="text-xs text-muted-foreground">Ce score mesure seulement si les informations sont remplies. Ce n&apos;est pas une note de Google et il ne prédit pas le classement.</p>
      {edit && <Editor id={edit} onClose={() => setEdit(null)} />}
      <Panel title={`Produits (${list.length})`} actions={<Button variant="outline" size="sm" onClick={() => downloadCsv("controle-seo.csv", list.map((r) => ({ produit: r.name, adresse: r.slug, score: r.score, etat: STATE[r.state][0], a_corriger: r.missing.map((c) => c.label).join(" ; ") })))}><Download className="size-4" /> CSV</Button>}>
        <select className={`${inputClass} mb-4 w-auto`} value={check} onChange={(e) => setCheck(e.target.value)} aria-label="Filtrer par point manquant"><option value="">Tous les points</option>{checks.map(([id, c]) => <option key={id} value={id}>{c.label} — {c.n}</option>)}</select>
        <ul className="divide-y text-sm">
          {list.slice(0, 200).map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{r.name}</p>
                <p className="text-xs text-muted-foreground">{r.missing.map((c) => c.label).join(" · ") || "Rien à signaler"}</p>
                {r.notes.length > 0 && <p className="mt-1 text-xs text-violet-700">Import : {r.notes.join(" ")}</p>}
              </div>
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", STATE[r.state][1])}>{STATE[r.state][0]} · {r.score}%</span>
              <Button size="sm" variant="outline" onClick={() => { setEdit(r.id); window.scrollTo({ top: 0 }); }}>Modifier le SEO</Button>
              {canCatalog && <Link href={`/admin/products/${r.id}`} className="self-center text-xs text-primary hover:underline">Fiche</Link>}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

export default function Page() {
  return <RequirePermission perm="seo"><PageHeader title="Contrôle SEO" description="Ce qui manque sur chaque produit, du plus incomplet au plus complet." /><Inner /></RequirePermission>;
}
