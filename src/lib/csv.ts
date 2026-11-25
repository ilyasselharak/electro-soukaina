/** CSV with a BOM (accents open correctly in Excel). Cells that look like formulas are neutralised. */
export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const heads = Object.keys(rows[0]);
  const cell = (x: unknown) => {
    let s = String(x ?? "");
    if (typeof x === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return "﻿" + [heads.join(";"), ...rows.map((r) => heads.map((h) => cell(r[h])).join(";"))].join("\r\n");
}

export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Parses ; or , separated text with quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const src = text.replace(/^﻿/, "");
  const first = src.split(/\r?\n/, 1)[0];
  const sep = (first.match(/;/g)?.length ?? 0) >= (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [[]];
  let cur = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { rows.at(-1)!.push(cur); cur = ""; }
    else if (c === "\n") { rows.at(-1)!.push(cur.replace(/\r$/, "")); cur = ""; rows.push([]); }
    else cur += c;
  }
  rows.at(-1)!.push(cur.replace(/\r$/, ""));
  const [heads, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  return (body ?? []).map((r) => Object.fromEntries((heads ?? []).map((h, i) => [h.trim(), (r[i] ?? "").replace(/^'(?=[=+\-@])/, "")])));
}
