const META_MAX = 155;

/** Product text (light Markdown) as one plain line, without its headings. */
export function plainText(text: string) {
  return text
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^#{1,6}\s/.test(l) && !/^-{3,}$/.test(l))
    .map((l) => l.replace(/^(?:[•–-]\s*(?=\p{L})|[*•–-]\s+|\d+[.)]\s+)/u, "").replace(/\*\*/g, ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cut between words, with "…" when something was left out. */
export function clip(text: string, max = META_MAX) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const at = cut.lastIndexOf(" ");
  return `${cut.slice(0, at > 0 ? at : max - 1).replace(/[\s,;:.–—-]+$/u, "")}…`;
}

/**
 * Meta description of a product without a hand-written one: its own text, and
 * `suffix` (delivery and payment) when there is room. With no text, its name.
 */
export function autoDescription(text: string, name: string, suffix: string) {
  const own = plainText(text);
  // A few words ("6 tasses") say nothing without the product's name.
  const body = clip(own.length >= 60 ? own : own && !own.includes(name) ? `${name} : ${own}` : own || name);
  const joined = `${body}${/[.!?…]$/.test(body) ? "" : "."} ${suffix}`;
  return joined.length <= META_MAX + 5 ? joined : body;
}
