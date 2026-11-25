"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import type { Doc } from "@convex/_generated/dataModel";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { RequirePermission } from "@/components/admin/admin-shell";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Field, inputClass } from "@/components/shared/field";
import { useAdminMutation } from "@/hooks/use-admin-mutation";

const EMPTY = { from: "", to: "", code: 301 as 301 | 302, isActive: true };
function Inner() {
  const list = useQuery(api.seoTools.redirects);
  const save = useAdminMutation(api.seoTools.saveRedirect, { success: "Redirection enregistrée" });
  const remove = useAdminMutation(api.seoTools.removeRedirect, { success: "Supprimée" });
  const [f, setF] = useState<typeof EMPTY & { id?: Doc<"redirects">["_id"] }>(EMPTY);
  return (
    <div className="space-y-6">
      <Panel title={f.id ? "Modifier" : "Nouvelle redirection"} description="301 : définitive. 302 : temporaire. Active en 1 à 2 minutes.">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_160px_auto]">
          <Field label="Ancienne adresse"><input className={inputClass} placeholder="/fr/ancienne-page" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
          <Field label="Nouvelle adresse"><input className={inputClass} placeholder="/fr/product/…" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
          <Field label="Type"><select className={inputClass} value={f.code} onChange={(e) => setF({ ...f, code: Number(e.target.value) as 301 | 302 })}><option value={301}>301 définitive</option><option value={302}>302 temporaire</option></select></Field>
          <div className="flex items-end gap-2"><Button disabled={save.pending || !f.from || !f.to} onClick={async () => { if ((await save.run({ id: f.id, from: f.from, to: f.to, code: f.code, isActive: f.isActive })) !== undefined) setF(EMPTY); }}><Plus className="size-4" /> Enregistrer</Button>{f.id && <Button variant="ghost" onClick={() => setF(EMPTY)}>Annuler</Button>}</div>
        </div>
      </Panel>
      <Panel title={`Redirections (${list?.length ?? "…"})`} description="Quand l'adresse d'un produit ou d'une catégorie change, l'ancienne est redirigée automatiquement.">
        <ul className="divide-y text-sm">{list?.map((r) => (
          <li key={r._id} className="flex flex-wrap items-center gap-3 py-2"><code className="min-w-0 flex-1 truncate">{r.from}</code>→<code className="min-w-0 flex-1 truncate">{r.to}</code><span>{r.code}</span>
            <Switch checked={r.isActive} aria-label="Active" onCheckedChange={(isActive) => save.run({ id: r._id, from: r.from, to: r.to, code: r.code, isActive })} />
            <Button size="icon" variant="ghost" aria-label="Modifier" onClick={() => setF({ id: r._id, from: r.from, to: r.to, code: r.code, isActive: r.isActive })}><Pencil className="size-4" /></Button>
            <ConfirmDialog trigger={<Button size="icon" variant="ghost" aria-label="Supprimer"><Trash2 className="size-4 text-destructive" /></Button>} title="Supprimer cette redirection ?" onConfirm={() => remove.run({ id: r._id })} />
          </li>))}</ul>
      </Panel>
    </div>
  );
}
export default function Page() {
  return <RequirePermission perm="seo"><PageHeader title="Redirections" /><Inner /></RequirePermission>;
}
