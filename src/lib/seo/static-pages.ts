import { getPageColumns } from "@/lib/seo/storage";
import { db } from "@/lib/db";
import { staticPageSeo } from "@/lib/db/schema";
import { isStaticPage } from "./routes";

// Cache the small set of static pages together, like the global SEO row.
let cache:
  | { rows: (typeof staticPageSeo.$inferSelect)[]; expires: number }
  | undefined;

export function invalidateStaticPageSeo() {
  cache = undefined;
}

export async function getStaticPageRows() {
  if (!(await getPageColumns()).ready) return [];
  if (!cache || cache.expires <= Date.now()) {
    const rows = await db.select().from(staticPageSeo);
    cache = {
      rows,
      expires: Date.now() + 300_000,
    };
  }
  return cache.rows;
}

export async function getStaticPageSeo(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (!isStaticPage(path)) return;
  return (await getStaticPageRows()).find((page) => page.path === path)?.seo;
}
