import { getPageColumns } from "@/lib/seo/storage";
import { db } from "@/lib/db";
import {
  blogCategories,
  blogPosts,
  categories,
  clientLogos,
  productCatalogs,
  products,
  services,
  teamMembers,
  testimonials,
} from "@/lib/db/schema";
import { categoryNameToSlug, productPath } from "@/lib/products/slug";
import { formatCanonicalURL } from "@/lib/utils";
import { eq, max } from "drizzle-orm";
import { getEffectiveGlobalSeo, buildCanonicalForRequest } from "./global-seo";
import type { PageSeo } from "./page-seo";
import { getStaticPageRows } from "./static-pages";
import { staticPages } from "./routes";

export interface SitemapEntry {
  loc: string;
  lastmod?: string;
}

export function formatSitemapDate(value: Date | string | null | undefined) {
  if (!value) return undefined;

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return undefined;
  }

  return date.toISOString();
}

export function xmlEscape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function toAbsoluteUrl(site: URL, pathname: string) {
  return new URL(pathname, site).href;
}

export function buildUrlSetXml(entries: SitemapEntry[]) {
  const body = entries
    .map((entry) => {
      const lastmod = entry.lastmod
        ? `<lastmod>${entry.lastmod}</lastmod>`
        : "";

      return `<url><loc>${xmlEscape(entry.loc)}</loc>${lastmod}</url>`;
    })
    .join("");

  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`
  );
}

export function buildSitemapIndexXml(entries: SitemapEntry[]) {
  const body = entries
    .map((entry) => {
      const lastmod = entry.lastmod
        ? `<lastmod>${entry.lastmod}</lastmod>`
        : "";

      return `<sitemap><loc>${xmlEscape(entry.loc)}</loc>${lastmod}</sitemap>`;
    })
    .join("");

  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</sitemapindex>`
  );
}

// Vite supplies these from the route sources in astro.config.mjs.
declare const __STATIC_PAGE_DATES__: Record<keyof typeof staticPages, string>;

export async function getPublicSitemapEntries(
  site: URL,
): Promise<SitemapEntry[]> {
  const effective = await getEffectiveGlobalSeo();
  if (!effective.robotsIndex) return [];
  const base = buildCanonicalForRequest({
    pathname: "/",
    site: site.href,
    requestOrigin: site.origin,
    canonicalBaseUrl: effective.canonicalBaseUrl,
  });

  const columns = await getPageColumns();
  const pages = await getStaticPageRows();
  const [
    categoryRows,
    productRows,
    serviceDates,
    posts,
    blogCategoryRows,
    catalog,
    team,
    clients,
    reviews,
  ] = await db.batch([
    db
      .select({
        name: categories.name,
        seo: columns.categories.seo,
        createdAt: categories.createdAt,
        updatedAt: columns.categories.updatedAt,
      })
      .from(categories)
      .orderBy(categories.displayOrder, categories.name),
    db
      .select({
        sku: products.sku,
        seo: columns.products.seo,
        updatedAt: products.updatedAt,
        categoryName: categories.name,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .orderBy(categories.name, products.name),
    db
      .select({
        createdAt: max(services.createdAt),
        updatedAt: max(columns.services.updatedAt),
      })
      .from(services),
    db
      .select({
        slug: blogPosts.slug,
        seo: columns.posts.seo,
        categoryId: blogPosts.categoryId,
        updatedAt: blogPosts.updatedAt,
        publishedAt: blogPosts.publishedAt,
      })
      .from(blogPosts)
      .where(eq(blogPosts.status, "published"))
      .orderBy(blogPosts.publishedAt),
    db
      .select(columns.blogCategories)
      .from(blogCategories)
      .orderBy(blogCategories.slug),
    db
      .select({ date: max(productCatalogs.updatedAt) })
      .from(productCatalogs)
      .where(eq(productCatalogs.isActive, true)),
    db.select({ date: max(teamMembers.createdAt) }).from(teamMembers),
    db
      .select({ date: max(clientLogos.createdAt) })
      .from(clientLogos)
      .where(eq(clientLogos.featuredOnHomepage, true)),
    db.select({ date: max(testimonials.createdAt) }).from(testimonials),
  ] as const);

  const entries: SitemapEntry[] = [];
  function add(path: string, seo: PageSeo | null | undefined, lastmod: Date) {
    if (seo?.noindex) return;
    const loc = toAbsoluteUrl(base, path);
    // Only submit URLs which are themselves canonical.
    if (seo?.canonicalUrl && formatCanonicalURL(seo.canonicalUrl) !== loc)
      return;
    entries.push({ loc, lastmod: formatSitemapDate(lastmod) });
  }

  const dates = new Map<string, Date>();
  function touch(path: string, date?: Date | null) {
    if (date && date > (dates.get(path) ?? new Date(0))) dates.set(path, date);
  }
  for (const [path, date] of Object.entries(__STATIC_PAGE_DATES__))
    touch(path, new Date(date));
  for (const page of pages) touch(page.path, page.updatedAt);
  touch("/", reviews[0].date);
  touch("/about", team[0].date);
  touch("/about", clients[0].date);
  touch("/catalog", catalog[0].date);

  for (const category of categoryRows) {
    const date = category.updatedAt ?? category.createdAt;
    touch("/", date);
    touch("/products", date);
    touch("/products/" + categoryNameToSlug(category.name), date);
  }
  for (const product of productRows) {
    const slug = categoryNameToSlug(product.categoryName);
    touch("/products/" + slug, product.updatedAt);
    touch("/quote", product.updatedAt);
    add(productPath(slug, product.sku), product.seo, product.updatedAt);
  }
  for (const category of categoryRows) {
    const path = "/products/" + categoryNameToSlug(category.name);
    add(path, category.seo, dates.get(path)!);
  }
  touch("/services", serviceDates[0].createdAt);
  touch("/services", serviceDates[0].updatedAt);
  const blogDates = new Map<string, Date>();
  for (const post of posts) {
    const date =
      post.publishedAt && post.publishedAt > post.updatedAt
        ? post.publishedAt
        : post.updatedAt;
    add("/blog/" + post.slug, post.seo, date);
    touch("/blog", date);
    if (
      post.categoryId &&
      date > (blogDates.get(post.categoryId) ?? new Date(0))
    ) {
      blogDates.set(post.categoryId, date);
    }
  }
  for (const category of blogCategoryRows) {
    const latest = blogDates.get(category.id);
    if (!latest) continue;
    const date = category.updatedAt ?? category.createdAt;
    add(
      "/blog/category/" + category.slug,
      category.seo,
      date > latest ? date : latest,
    );
  }
  for (const path of Object.keys(staticPages)) {
    add(path, pages.find((page) => page.path === path)?.seo, dates.get(path)!);
  }
  return entries;
}
