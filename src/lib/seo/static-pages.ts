import { db } from "@/lib/db";
import { staticPageSeo } from "@/lib/db/schema";
import type { PageSeo } from "./page-seo";
import { isStaticPage } from "./routes";

// Cache the small set of static pages together, like the global SEO row.
let cache: { rows: Map<string, PageSeo>; expires: number } | undefined;

export function invalidateStaticPageSeo() {
  cache = undefined;
}

export async function getStaticPageSeo(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (!isStaticPage(path)) return;
  if (!cache || cache.expires <= Date.now()) {
    const rows = await db.select().from(staticPageSeo);
    cache = {
      rows: new Map(rows.map((row) => [row.path, row.seo])),
      expires: Date.now() + 300_000,
    };
  }
  return cache.rows.get(path);
}
