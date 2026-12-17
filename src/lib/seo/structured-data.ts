import type { FaqItem } from "./page-seo";

export type Breadcrumb = { name: string; path: string };

export function breadcrumbList(crumbs: Breadcrumb[], base: URL) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map(({ name, path }, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: new URL(path, base).href,
    })),
  };
}

export function faqPage(items: FaqItem[]) {
  return {
    "@type": "FAQPage",
    mainEntity: items.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}

// JSON-LD is placed in a raw script element. Even quoted text can close it.
export function serializeJsonLd(value: object) {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}
