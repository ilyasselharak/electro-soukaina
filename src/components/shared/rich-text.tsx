import { Fragment } from "react";

const BULLET = /^\s*(?:[*•–-]|\d+[.)])\s+/;

function Inline({ text }: { text: string }) {
  return <>{text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>))}</>;
}

/** Safe light formatting (never raw HTML): ## headings, - lists, **bold**. */
export function RichText({ text }: { text: string }) {
  const blocks: ({ t: "h" | "p"; x: string } | { t: "ul"; x: string[] })[] = [];
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line || /^-{3,}$/.test(line)) continue;
    const last = blocks.at(-1);
    if (/^#{1,6}\s/.test(line)) blocks.push({ t: "h", x: line.replace(/^#+\s*/, "").replace(/\*\*/g, "") });
    else if (BULLET.test(line)) {
      const item = line.replace(BULLET, "");
      if (last?.t === "ul") last.x.push(item);
      else blocks.push({ t: "ul", x: [item] });
    } else if (/^\*\*.+\*\*:?$/.test(line) || (/[:：]$/.test(line) && line.length < 70)) blocks.push({ t: "h", x: line.replace(/\*\*/g, "").replace(/[:：]$/, "") });
    else blocks.push({ t: "p", x: line });
  }
  return (
    <div className="space-y-4 leading-relaxed text-foreground/85">
      {blocks.map((b, i) => b.t === "h" ? <h3 key={i} className="pt-2 text-base font-bold text-navy">{b.x}</h3> : b.t === "ul" ? <ul key={i} className="list-disc space-y-1.5 ps-5 marker:text-primary">{b.x.map((x, n) => <li key={n}><Inline text={x} /></li>)}</ul> : <p key={i}><Inline text={b.x} /></p>)}
    </div>
  );
}
