/**
 * A search-result description from longer text: whole sentences up to
 * `max` characters, or cut at a word with an ellipsis. Search engines show
 * about 155 characters, so a mid-word cut at 160 reads as broken.
 */
export function metaDescription(text: string | null | undefined, max = 155): string {
  const clean = (text ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  let out = "";
  for (const sentence of clean.match(/[^.!?]+[.!?]+(\s|$)/g) ?? []) {
    if ((out + sentence).trim().length > max) break;
    out += sentence;
  }
  out = out.trim();
  if (out.length >= 70) return out;
  const cut = clean.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[\s,;:-]+$/, "");
  return `${cut}…`;
}
