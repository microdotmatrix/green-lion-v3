import { z } from "zod";

export type FaqItem = { question: string; answer: string };

/** Each Q line starts a pair. Answers can span multiple paragraphs. */
export function parseFaq(text?: string): FaqItem[] | null {
  if (!text?.trim()) return [];
  const items: FaqItem[] = [];
  for (const block of text.trim().split(/\r?\n(?=[ \t]*Q:)/i)) {
    const match = /^Q:([^\r\n]+)\r?\n\s*A:([\s\S]+)$/i.exec(block.trim());
    const question = match?.[1].trim();
    const answer = match?.[2].trim();
    if (!question || !answer || /^\s*[QA]:/im.test(answer)) return null;
    items.push({ question, answer });
  }
  return items;
}

const urlField = (allowPath: boolean) =>
  z
    .string()
    .trim()
    .max(2000)
    .refine(
      (input) => {
        if (!input) return true;
        const relative = allowPath && /^\/(?!\/)/.test(input);
        if (!relative && !/^https?:\/\/[^/]/i.test(input)) return false;
        if (/[\\\s]/.test(input)) return false;
        try {
          const url = new URL(input, "https://example.com");
          return (
            !url.username &&
            !url.password &&
            (allowPath || !input.includes("#"))
          );
        } catch {
          return false;
        }
      },
      allowPath
        ? "Use a full image URL or a path starting with /."
        : "Use a full HTTP or HTTPS URL without a fragment.",
    );

export const pageSeoSchema = z
  .object({
    metaTitle: z.string().trim().max(200),
    metaDescription: z.string().trim().max(2000),
    ogImageUrl: urlField(true),
    canonicalUrl: urlField(false),
    noindex: z.boolean(),
    faq: z
      .string()
      .trim()
      .max(20000)
      .refine(
        (value) => parseFaq(value) !== null,
        "Start each question with Q: and its answer on the next line with A:.",
      ),
  })
  .partial()
  .strict();

export type PageSeo = z.infer<typeof pageSeoSchema>;
