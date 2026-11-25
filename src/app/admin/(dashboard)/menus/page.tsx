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
import { Field, inputClass } from "@/components/shared/field";
import { useAdminMutation } from "@/hooks/use-admin-mutation";

type Form = { id?: Doc<"navItems">["_id"]; menu: "header" | "footer"; labelFr: string; labelAr: string; href: string; order: number; isActive: boolean };
const EMPTY: Form = { menu: "header", labelFr: "", labelAr: "", href: "", order: 0, isActive: true };
function Inner() {
  const list = useQuery(api.content.adminMenus);
  const save = useAdminMutation(api.content.saveMenuItem, { success: "Menu enregistré" });
  const remove = useAdminMutation(api.content.removeMenuItem, { success: "Supprimé" });
  const [f, setF] = useState<Form>(EMPTY);
  return (
    <div className="space-y-6">
      <Panel title={f.id ? "Modifier le lien" : "Ajouter un lien"} description="Ces liens s'ajoutent aux catégories et aux pages existantes. Lien interne : /offers, /p/ma-page, /blog.">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Emplacement"><select className={inputClass} value={f.menu} onChange={(e) => setF({ ...f, menu: e.target.value as Form["menu"] })}><option value="header">Menu du haut</option><option value="footer">Pied de page</option></select></Field>
          <Field label="Libellé (FR)"><input className={inputClass} value={f.labelFr} onChange={(e) => setF({ ...f, labelFr: e.target.value })} /></Field>
          <Field label="Libellé (AR)"><input className={inputClass} dir="rtl" value={f.labelAr} onChange={(e) => setF({ ...f, labelAr: e.target.value })} /></Field>
          <Field label="Lien"><input className={inputClass} value={f.href} onChange={(e) => setF({ ...f, href: e.target.value })} /></Field>
          <Field label="Ordre"><input className={inputClass} type="number" value={f.order} onChange={(e) => setF({ ...f, order: Number(e.target.value) })} /></Field>
          <div className="flex items-end gap-2"><Button disabled={save.pending} onClick={async () => { if ((await save.run(f)) !== undefined) setF(EMPTY); }}><Plus className="size-4" /> Enregistrer</Button>{f.id && <Button variant="ghost" onClick={() => setF(EMPTY)}>Annuler</Button>}</div>
        </div>
      </Panel>
      <Panel title="Liens"><ul className="divide-y text-sm">{list?.map((i) => <li key={i._id} className="flex items-center gap-3 py-2"><span className="w-28 text-xs text-muted-foreground">{i.menu === "header" ? "Haut" : "Pied de page"}</span><span className="flex-1">{i.labelFr} · <code>{i.href}</code></span><Button size="icon" variant="ghost" aria-label="Modifier" onClick={() => setF({ id: i._id, menu: i.menu, labelFr: i.labelFr, labelAr: i.labelAr, href: i.href, order: i.order, isActive: i.isActive })}><Pencil className="size-4" /></Button><ConfirmDialog trigger={<Button size="icon" variant="ghost" aria-label="Supprimer"><Trash2 className="size-4 text-destructive" /></Button>} title="Supprimer ce lien ?" onConfirm={() => remove.run({ id: i._id })} /></li>)}</ul></Panel>
    </div>
  );
}
export default function Page() {
  return <RequirePermission perm="content"><PageHeader title="Menus" /><Inner /></RequirePermission>;
}
