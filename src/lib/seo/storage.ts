import { getTableColumns, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  blogCategories,
  blogPosts,
  categories,
  products,
  services,
} from "@/lib/db/schema";
import type { PageSeo } from "./page-seo";

// A deploy preview can read the current database before its migration is applied.
// Resolve the schema once per server process and retry a pending migration later.
const current = {
  ready: true,
  products: getTableColumns(products),
  categories: getTableColumns(categories),
  services: getTableColumns(services),
  posts: getTableColumns(blogPosts),
  blogCategories: getTableColumns(blogCategories),
};
const seo = sql<PageSeo | null>`null::jsonb`;
const legacy = {
  ready: false,
  products: { ...current.products, seo },
  categories: { ...current.categories, seo, updatedAt: categories.createdAt },
  services: { ...current.services, updatedAt: services.createdAt },
  posts: { ...current.posts, seo },
  blogCategories: {
    ...current.blogCategories,
    seo,
    updatedAt: blogCategories.createdAt,
  },
};

let cached:
  | { columns: typeof current | typeof legacy; expires: number }
  | undefined;

export async function getPageColumns() {
  if (cached && cached.expires > Date.now()) return cached.columns;

  const result = await db.execute<{ ready: boolean }>(sql`
    select to_regclass('public.static_page_seo') is not null as ready
  `);
  const columns = result.rows[0].ready ? current : legacy;
  cached = { columns, expires: columns.ready ? Infinity : Date.now() + 60_000 };
  return columns;
}
