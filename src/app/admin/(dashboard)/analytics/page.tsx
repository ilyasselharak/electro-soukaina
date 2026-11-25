"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { RequirePermission } from "@/components/admin/admin-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { dh } from "@/lib/admin-format";
import { cn } from "@/lib/utils";

function Top({ title, rows, empty }: { title: string; rows: { key: string; count: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Panel title={title}>{rows.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : <ul className="space-y-2 text-sm">{rows.map((r) => <li key={r.key}><div className="flex justify-between gap-3"><span className="truncate">{r.key}</span><span className="tabular-nums">{r.count}</span></div><div className="mt-1 h-1.5 rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${(100 * r.count) / max}%` }} /></div></li>)}</ul>}</Panel>
  );
}
function Inner() {
  const [days, setDays] = useState(30);
  const r = useQuery(api.analytics.report, { days });
  if (!r) return <Skeleton className="h-96 rounded-2xl" />;
  const tiles: [string, string][] = [
    ["Visites", String(r.visits)], ["Pages vues", String(r.pages)], ["Commandes", String(r.orders)], ["Chiffre d'affaires", dh(r.revenue)],
    ["Taux de conversion", r.conversion === null ? "—" : `${(100 * r.conversion).toFixed(1)} %`], ["Ajouts au panier", String(r.addToCart)], ["Débuts de commande", String(r.checkouts)], ["Clics WhatsApp", String(r.whatsapp)],
  ];
  const max = Math.max(1, ...r.daily.map((d) => d.visits));
  const none = "Pas encore de données.";
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">{[7, 30, 90].map((d) => <button key={d} type="button" onClick={() => setDays(d)} className={cn("rounded-full border px-3 py-1.5 text-xs font-semibold", days === d ? "border-primary bg-primary text-white" : "bg-white")}>{d} jours</button>)}
        <p className="text-xs text-muted-foreground">{r.since ? `Données réelles du site depuis le ${r.since}.` : "Aucune visite enregistrée : les chiffres apparaîtront après l'ouverture."} Comptage interne, sans cookie ni donnée personnelle.</p></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{tiles.map(([l, x]) => <Panel key={l}><p className="text-2xl font-bold tabular-nums">{x}</p><p className="text-xs text-muted-foreground">{l}</p></Panel>)}</div>
      <Panel title="Visites et commandes par jour">{r.daily.length === 0 ? <p className="text-sm text-muted-foreground">{none}</p> : <div className="flex h-44 items-end gap-1 overflow-x-auto">{r.daily.map((d) => <div key={d.day} className="flex min-w-3 flex-1 flex-col items-center justify-end" title={`${d.day} : ${d.visits} visites, ${d.orders} commandes, ${dh(d.revenue)}`}><span className="text-[10px] tabular-nums">{d.orders || ""}</span><div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(2, (130 * d.visits) / max)}px` }} /></div>)}</div>}</Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Top title="Produits les plus vus" rows={r.topProducts} empty={none} /><Top title="Catégories les plus vues" rows={r.topCategories} empty={none} />
        <Top title="Recherches" rows={r.searches} empty={none} /><Top title="Sources de trafic" rows={r.sources} empty={none} />
      </div>
      <Panel title="Meilleures ventes (commandes réelles)">{r.sold.length === 0 ? <p className="text-sm text-muted-foreground">Aucune commande.</p> : <ul className="divide-y text-sm">{r.sold.map((s) => <li key={s.name} className="flex justify-between py-2"><span>{s.name}</span><span className="tabular-nums">{s.quantity} · {dh(s.revenue)}</span></li>)}</ul>}</Panel>
    </div>
  );
}
export default function Page() {
  return <RequirePermission perm="stats"><PageHeader title="Statistiques" /><Inner /></RequirePermission>;
}
