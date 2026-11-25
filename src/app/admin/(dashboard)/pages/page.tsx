"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import type { Doc } from "@convex/_generated/dataModel";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { RequirePermission } from "@/components/admin/admin-shell";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { ContentEditor, EMPTY_CONTENT } from "@/components/admin/content-editor";
import { Button } from "@/components/ui/button";
import { useAdminMutation } from "@/hooks/use-admin-mutation";

function Inner() {
  const list = useQuery(api.content.pages);
  const save = useAdminMutation(api.content.savePage, { success: "Enregistré" });
  const remove = useAdminMutation(api.content.removePage, { success: "Supprimé" });
  const [edit, setEdit] = useState<Doc<"pages"> | "new" | null>(null);
  return (
    <div className="space-y-6">
      {edit ? (
        <Panel title={edit === "new" ? "Nouveau" : edit.titleFr}>
          <ContentEditor key={edit === "new" ? "new" : edit._id} base="p" initial={edit === "new" ? EMPTY_CONTENT : edit} pending={save.pending} onCancel={() => setEdit(null)}
            onSave={async (x) => {
              const ok = await save.run({ id: edit === "new" ? undefined : edit._id, slug: x.slug, titleFr: x.titleFr, titleAr: x.titleAr, bodyFr: x.bodyFr, bodyAr: x.bodyAr, seo: x.seo, isPublished: x.isPublished });
              if (ok !== undefined) setEdit(null);
            }} />
        </Panel>
      ) : <Button onClick={() => setEdit("new")}><Plus className="size-4" /> Ajouter</Button>}
      <Panel title={`Liste (${list?.length ?? "…"})`}>
        {list?.length === 0 && <p className="text-sm text-muted-foreground">Rien pour le moment.</p>}
        <ul className="divide-y text-sm">{list?.map((p) => (
          <li key={p._id} className="flex items-center gap-3 py-2"><span className="flex-1"><b>{p.titleFr}</b> <span className="text-muted-foreground">/fr/p/{p.slug}</span></span><span className="text-xs">{p.isPublished ? "Publié" : "Brouillon"}</span>
            <Button size="icon" variant="ghost" aria-label="Modifier" onClick={() => setEdit(p)}><Pencil className="size-4" /></Button>
            <ConfirmDialog trigger={<Button size="icon" variant="ghost" aria-label="Supprimer"><Trash2 className="size-4 text-destructive" /></Button>} title="Supprimer ?" onConfirm={() => remove.run({ id: p._id })} /></li>))}</ul>
      </Panel>
    </div>
  );
}
export default function Page() {
  return <RequirePermission perm="content"><PageHeader title="Pages" /><Inner /></RequirePermission>;
}
