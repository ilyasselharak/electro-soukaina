"use client";

import type { Doc } from "@convex/_generated/dataModel";
import type { SyncGroup } from "@convex/lib/validators";
import { ExternalLink } from "lucide-react";
import { api } from "@convex/_generated/api";
import { Button } from "@/components/ui/button";
import { useAdminMutation } from "@/hooks/use-admin-mutation";
import { dateTime } from "@/lib/admin-format";
import { Panel } from "./page-header";

const GROUPS: [SyncGroup, string][] = [["info", "Nom et caractéristiques"], ["descriptions", "Descriptions"], ["prices", "Prix"], ["images", "Images"], ["stock", "Stock"], ["seo", "SEO"]];

/** Link with the source product: points to check, and what a sync may not overwrite. */
export function SourcePanel({ product }: { product: Doc<"products"> }) {
  const lock = useAdminMutation(api.importer.setLocks, { success: "Protection enregistrée", revalidate: false });
  const clear = useAdminMutation(api.importer.clearNotes, { success: "Vérifié", revalidate: false });
  if (!product.sourceId) return null;
  const locked = new Set(product.lockedGroups ?? []);
  return (
    <Panel title="Produit importé" description={product.sourceSyncedAt ? `Dernière synchronisation : ${dateTime(product.sourceSyncedAt)}` : undefined}>
      {product.sourceUrl && <a href={product.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">Fiche source <ExternalLink className="size-3.5" /></a>}
      {!!product.reviewNotes?.length && (
        <div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900"><p className="mb-1 font-semibold">À vérifier</p><ul className="list-disc space-y-1 ps-4">{product.reviewNotes.map((n) => <li key={n}>{n}</li>)}</ul><Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => clear.run({ productId: product._id })}>Marquer comme vérifié</Button></div>
      )}
      <p className="mb-2 mt-4 text-xs font-semibold text-muted-foreground">Protégé contre la synchronisation</p>
      {GROUPS.map(([g, label]) => <label key={g} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={locked.has(g)} onChange={(e) => { const n = new Set(locked); if (e.target.checked) n.add(g); else n.delete(g); lock.run({ productId: product._id, groups: [...n] }); }} />{label}</label>)}
    </Panel>
  );
}
