"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { toast } from "sonner";
import { Download, Loader2, Upload } from "lucide-react";
import { api } from "@convex/_generated/api";
import { PageHeader, Panel } from "@/components/admin/page-header";
import { RequirePermission } from "@/components/admin/admin-shell";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Button } from "@/components/ui/button";
import { downloadCsv, parseCsv } from "@/lib/csv";
import { errorMessage } from "@/lib/convex-errors";
import { revalidateStorefront } from "@/app/admin/actions";

type Row = FunctionArgs<typeof api.productCsv.importRows>["rows"][number];
type Result = FunctionReturnType<typeof api.productCsv.importRows>;
// Convex returns fields alphabetically: the file keeps a readable order.
const COLUMNS = ["sku", "nameFr", "nameAr", "category", "brand", "price", "oldPrice", "stock", "status", "warrantyFr", "seoTitleFr", "seoTitleAr", "seoDescriptionFr", "seoDescriptionAr", "variants", "sourceUrl"] as const;
const num = (s?: string) => { const t = s?.trim().replace(",", "."); return t ? Number(t) : undefined; };

function Inner() {
  const rows = useQuery(api.productCsv.rows);
  const send = useMutation(api.productCsv.importRows);
  const [input, setInput] = useState<Row[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (data: Row[], dryRun: boolean) => {
    setBusy(true);
    try {
      const out: Result = [];
      for (let i = 0; i < data.length; i += 200) out.push(...(await send({ rows: data.slice(i, i + 200), dryRun })));
      setResult(out);
      if (!dryRun) { setInput([]); toast.success(`${out.filter((r) => r.result === "updated").length} produits modifiés`); revalidateStorefront().catch(() => {}); }
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const read = async (file?: File) => {
    if (!file) return;
    const parsed = parseCsv(await file.text()).filter((r) => r.sku?.trim());
    const data = parsed.map((r): Row => ({
      sku: r.sku, nameFr: r.nameFr || undefined, nameAr: r.nameAr || undefined, category: r.category || undefined, price: num(r.price), oldPrice: num(r.oldPrice), stock: num(r.stock),
      status: ["published", "draft", "archived"].includes(r.status) ? (r.status as Row["status"]) : undefined, warrantyFr: r.warrantyFr === undefined ? undefined : r.warrantyFr,
      seoTitleFr: r.seoTitleFr || undefined, seoTitleAr: r.seoTitleAr || undefined, seoDescriptionFr: r.seoDescriptionFr || undefined, seoDescriptionAr: r.seoDescriptionAr || undefined,
    }));
    if (!data.length) return toast.error("Aucune ligne avec un SKU.");
    if (data.some((r) => [r.price, r.oldPrice, r.stock].some((n) => n !== undefined && !Number.isFinite(n)))) return toast.error("Un prix ou un stock n'est pas un nombre.");
    setInput(data);
    await run(data, true);
  };
  const changes = result?.filter((r) => r.result === "updated").length ?? 0;
  return (
    <div className="space-y-6">
      <Panel title="Exporter" description="Tous les produits, pour Excel ou une sauvegarde."><Button disabled={!rows} onClick={() => rows && downloadCsv("produits.csv", rows.map((r) => Object.fromEntries(COLUMNS.map((c) => [c, r[c]]))))}><Download className="size-4" /> Exporter {rows?.length ?? ""} produits</Button></Panel>
      <Panel title="Importer des modifications" description="Les produits sont retrouvés par SKU. Aucun produit n'est créé ni supprimé. Vous voyez l'aperçu avant d'appliquer.">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-semibold"><Upload className="size-4" /> Choisir un fichier CSV<input type="file" accept=".csv,text/csv" hidden onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} /></label>
        {busy && <Loader2 className="ms-3 inline size-4 animate-spin" />}
        {result && (
          <div className="mt-4">
            <p className="text-sm"><b>{changes}</b> à modifier · {result.filter((r) => r.result === "same").length} identiques · <span className="text-destructive">{result.filter((r) => r.result === "error").length} erreurs</span></p>
            <ul className="mt-2 max-h-72 overflow-y-auto rounded-xl bg-secondary/60 p-3 text-xs">{result.filter((r) => r.result !== "same").map((r, i) => <li key={i} className={r.result === "error" ? "text-destructive" : ""}>{r.sku} — {r.message}</li>)}</ul>
            {input.length > 0 && changes > 0 && <ConfirmDialog trigger={<Button className="mt-3" disabled={busy}>Appliquer {changes} modifications</Button>} destructive={false} title={`Modifier ${changes} produits ?`} onConfirm={() => run(input, false)} />}
          </div>
        )}
      </Panel>
    </div>
  );
}
export default function Page() {
  return <RequirePermission perm="catalog"><PageHeader title="CSV produits" description="Exporter le catalogue et modifier des produits en lot." /><Inner /></RequirePermission>;
}
