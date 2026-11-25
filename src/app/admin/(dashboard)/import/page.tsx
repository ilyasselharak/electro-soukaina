"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { Download, ExternalLink, Loader2, RefreshCw, Search } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { Preview, PreviewRow } from "@convex/importer";
import type { SyncGroup } from "@convex/lib/validators";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { RequirePermission } from "@/components/admin/admin-shell";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/shared/field";
import { useAdminAction } from "@/hooks/use-admin-mutation";
import { errorMessage } from "@/lib/convex-errors";
import { dateTime, dh } from "@/lib/admin-format";
import { cn } from "@/lib/utils";

const GROUPS: { id: SyncGroup; label: string }[] = [
  { id: "info", label: "Nom, marque, caractéristiques" },
  { id: "descriptions", label: "Descriptions" },
  { id: "prices", label: "Prix et variantes" },
  { id: "images", label: "Images" },
  { id: "stock", label: "Stock" },
  { id: "seo", label: "SEO" },
];
const G = Object.fromEntries(GROUPS.map((g) => [g.id, g.label])) as Record<SyncGroup, string>;
const STATE: Record<PreviewRow["state"], { label: string; tone: string }> = {
  new: { label: "Nouveau", tone: "bg-sky-100 text-sky-800" },
  changed: { label: "Modifié à la source", tone: "bg-amber-100 text-amber-800" },
  linked: { label: "À jour", tone: "bg-emerald-100 text-emerald-800" },
  unavailable: { label: "Indisponible à la source", tone: "bg-zinc-200 text-zinc-700" },
  duplicate: { label: "Doublon possible", tone: "bg-rose-100 text-rose-800" },
  hidden: { label: "Masqué à la source", tone: "bg-zinc-100 text-zinc-600" },
};

function History() {
  const jobs = useQuery(api.importer.jobs);
  const [open, setOpen] = useState<Id<"importJobs"> | null>(null);
  const logs = useQuery(api.importer.jobLogs, open ? { jobId: open } : "skip");
  return (
    <Panel title="Historique" description="Chaque importation ou mise à jour, avec le détail par produit.">
      {jobs?.length === 0 && <p className="text-sm text-muted-foreground">Aucune importation.</p>}
      <ul className="divide-y text-sm">
        {jobs?.map((j) => (
          <li key={j._id} className="py-3">
            <button type="button" onClick={() => setOpen(open === j._id ? null : j._id)} className="flex w-full flex-wrap items-center justify-between gap-2 text-start">
              <span>
                <b>{j.kind === "import" ? "Importation" : "Mise à jour"}</b> · {dateTime(j._creationTime)} · {j.userName}
                {j.force && " · forcée"}
              </span>
              <span className="flex items-center gap-2 tabular-nums">
                {j.status === "running" && <Loader2 className="size-4 animate-spin" />}
                {j.done}/{j.total} · {j.created} créés · {j.updated} modifiés · {j.skipped} ignorés · <span className={j.failed ? "font-semibold text-destructive" : ""}>{j.failed} échecs</span>
              </span>
            </button>
            {j.status === "running" && <div className="mt-2 h-1.5 rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(100 * j.done) / Math.max(1, j.total)}%` }} /></div>}
            {open === j._id && (
              <ul className="mt-3 max-h-80 space-y-1 overflow-y-auto rounded-xl bg-secondary/60 p-3 text-xs">
                {logs?.map((l) => <li key={l._id}><b className={l.result === "failed" ? "text-destructive" : ""}>{l.result === "created" ? "Créé" : l.result === "updated" ? "Modifié" : l.result === "skipped" ? "Ignoré" : "Échec"}</b> — {l.name}{l.message ? ` : ${l.message}` : ""}</li>)}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Inner() {
  const load = useAdminAction(api.importer.preview);
  const start = useMutation(api.importer.start);
  const [data, setData] = useState<Preview | null>(null);
  const [filter, setFilter] = useState<"all" | PreviewRow["state"]>("all");
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [groups, setGroups] = useState<Set<SyncGroup>>(new Set());
  const [force, setForce] = useState(false);

  const refresh = async () => {
    const res = await load.run({});
    if (res) { setData(res); setSelected(new Set()); }
  };
  const rows = useMemo(() => (data?.rows ?? []).filter((r) => (filter === "all" || r.state === filter) && (!category || r.category === category) && (!q || `${r.name} ${r.brand ?? ""}`.toLowerCase().includes(q.toLowerCase()))), [data, filter, category, q]);
  const counts = useMemo(() => (data?.rows ?? []).reduce<Record<string, number>>((m, r) => ({ ...m, [r.state]: (m[r.state] ?? 0) + 1 }), {}), [data]);
  const cats = useMemo(() => [...new Set((data?.rows ?? []).map((r) => r.category))].filter(Boolean).sort(), [data]);
  const run = async (kind: "import" | "update", sourceIds: string[]) => {
    try {
      await start({ kind, sourceIds, groups: kind === "import" ? GROUPS.map((g) => g.id) : [...groups], publish: false, force });
      toast.success("Lancé : suivez l'avancement dans l'historique.");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const picked = [...selected];
  const chosen = (data?.rows ?? []).filter((r) => selected.has(r.sourceId));
  const toImport = chosen.filter((r) => !r.productId).map((r) => r.sourceId);
  const toUpdate = chosen.filter((r) => r.productId).map((r) => r.sourceId);
  const willChange = chosen.filter((r) => r.productId && r.changes.some((c) => groups.has(c) && (force || !r.locked.includes(c)))).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button onClick={refresh} disabled={load.pending}>{load.pending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} {data ? "Actualiser l'aperçu" : "Comparer avec Electro Darna"}</Button>
        {data && <p className="self-center text-xs text-muted-foreground">Aperçu du {dateTime(data.fetchedAt)}. Rien n&apos;est modifié tant que vous ne lancez pas une action.</p>}
      </div>
      {data && (
        <>
          {data.missing.length > 0 && (
            <Panel title={`Supprimés chez Electro Darna (${data.missing.length})`} description="Conservés ici : à vous de les garder, dépublier ou supprimer.">
              <ul className="space-y-1 text-sm">{data.missing.map((m) => <li key={m.sourceId}><Link className="text-primary hover:underline" href={`/admin/products/${m.productId}`}>{m.name}</Link></li>)}</ul>
            </Panel>
          )}
          <Panel title="Aperçu avant importation" description="Sélectionnez des produits, une catégorie ou tout, puis choisissez l'action.">
            <div className="mb-4 flex flex-wrap gap-2">
              {(["all", "new", "changed", "linked", "duplicate", "unavailable", "hidden"] as const).map((f) => (
                <button key={f} type="button" onClick={() => setFilter(f)} className={cn("rounded-full border px-3 py-1.5 text-xs font-semibold", filter === f ? "border-primary bg-primary text-white" : "bg-white")}>{f === "all" ? `Tous (${data.rows.length})` : `${STATE[f].label} (${counts[f] ?? 0})`}</button>
              ))}
            </div>
            <div className="mb-4 flex flex-wrap gap-2">
              <label className="relative min-w-52 flex-1"><Search className="absolute start-3 top-3 size-4 text-muted-foreground" /><input className={`${inputClass} ps-9`} placeholder="Nom ou marque" value={q} onChange={(e) => setQ(e.target.value)} /></label>
              <select className={`${inputClass} w-auto`} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Catégorie source"><option value="">Toutes les catégories source</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
              <Button variant="outline" onClick={() => setSelected(new Set(rows.filter((r) => r.state !== "hidden").map((r) => r.sourceId)))}>Sélectionner les {rows.length} affichés</Button>
              {picked.length > 0 && <Button variant="ghost" onClick={() => setSelected(new Set())}>Vider</Button>}
            </div>
            <div className="max-h-[560px] overflow-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-secondary text-xs"><tr><th className="p-2" /><th className="p-2 text-start">Produit</th><th className="p-2 text-start">État</th><th className="p-2 text-end">Prix source</th><th className="p-2 text-end">Prix ici</th><th className="p-2 text-start">Changements / à vérifier</th></tr></thead>
                <tbody className="divide-y">
                  {rows.slice(0, 400).map((r) => (
                    <tr key={r.sourceId} className="align-top">
                      <td className="p-2"><input type="checkbox" aria-label={r.name} checked={selected.has(r.sourceId)} onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(r.sourceId); else n.delete(r.sourceId); return n; })} /></td>
                      <td className="p-2"><div className="flex gap-2">{r.image && <Image src={r.image} alt="" width={40} height={40} className="size-10 rounded-lg border object-contain" />}<div><a href={r.url} target="_blank" rel="noreferrer" className="font-medium hover:text-primary">{r.name} <ExternalLink className="inline size-3" /></a><p className="text-xs text-muted-foreground">{r.category} → {r.target}{r.variants ? ` · ${r.variants} variantes` : ""} · {r.images} images</p></div></div></td>
                      <td className="p-2"><span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", STATE[r.state].tone)}>{STATE[r.state].label}</span>{r.duplicateName && <p className="mt-1 text-xs">{r.duplicateName}</p>}</td>
                      <td className="p-2 text-end tabular-nums">{dh(r.price)}{r.oldPrice ? <s className="block text-xs text-muted-foreground">{dh(r.oldPrice)}</s> : null}</td>
                      <td className="p-2 text-end tabular-nums">{r.localPrice === null ? "—" : dh(r.localPrice)}</td>
                      <td className="p-2 text-xs">{r.changes.map((c) => <span key={c} className={cn("me-1 inline-block rounded px-1.5 py-0.5", r.locked.includes(c) ? "bg-violet-100 text-violet-800" : "bg-amber-100")}>{G[c]}{r.locked.includes(c) ? " (protégé)" : ""}</span>)}{r.notes.map((n) => <p key={n} className="text-muted-foreground">• {n}</p>)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel title={`Action sur ${picked.length} produit(s)`} description="Les nouveaux produits arrivent en brouillon. Les parties modifiées à la main ici sont protégées.">
            <fieldset className="mb-4 flex flex-wrap gap-3 text-sm"><legend className="mb-2 text-xs font-semibold text-muted-foreground">Pour une mise à jour, synchroniser :</legend>
              {GROUPS.map((g) => <label key={g.id} className="flex items-center gap-2 rounded-lg border px-3 py-2"><input type="checkbox" checked={groups.has(g.id)} onChange={(e) => setGroups((s) => { const n = new Set(s); if (e.target.checked) n.add(g.id); else n.delete(g.id); return n; })} />{g.label}</label>)}
            </fieldset>
            <label className="mb-4 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={force} onChange={(e) => setForce(e.target.checked)} /><span>Autoriser le remplacement des parties protégées et l&apos;import des doublons possibles</span></label>
            <div className="flex flex-wrap gap-2">
              <ConfirmDialog trigger={<Button disabled={!toImport.length}><Download className="size-4" /> Importer {toImport.length} nouveau(x)</Button>} destructive={force} title={`Importer ${toImport.length} produits en brouillon ?`} description="Images, textes, prix et caractéristiques sont copiés. Rien n'est publié." onConfirm={() => run("import", toImport)} />
              <ConfirmDialog trigger={<Button variant="outline" disabled={!toUpdate.length || !groups.size}><RefreshCw className="size-4" /> Mettre à jour {willChange} produit(s)</Button>} destructive={force} title={`Mettre à jour ${willChange} produits ?`} description={`Parties : ${[...groups].map((g) => G[g]).join(", ")}.${force ? " Les modifications faites à la main seront remplacées." : " Les parties protégées sont conservées."}`} onConfirm={() => run("update", toUpdate)} />
            </div>
          </Panel>
        </>
      )}
      <History />
    </div>
  );
}

export default function ImportPage() {
  return (
    <RequirePermission perm="catalog">
      <PageHeader title="Import Electro Darna" description="Importer, comparer et synchroniser, sans écraser vos modifications." />
      <Inner />
    </RequirePermission>
  );
}
