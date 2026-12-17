// Perennial Content API v1 (Green Lion, 2026-12-17). Lets Perennial (the blog tool
// Green Lion uses) create, update and delete blog posts through a bearer token,
// alongside the admin editor. Posts land in the same blog_posts table.
//
// Env: PERENNIAL_API_TOKEN (Netlify). Unset = every call answers 401.
import { db } from "@/lib/db";
import { blogCategories, blogPosts } from "@/lib/db/schema";
import { readingTimeMinutes } from "@/lib/reading-time";
import { getSecret } from "astro:env/server";
import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import sanitizeHtml from "sanitize-html";
import slugify from "slugify";

export const SITE_URL = "https://greenlioninnovations.com";

const sanitizeConfig: sanitizeHtml.IOptions = {
  allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "h1", "h2", "h3", "h4"],
  allowedAttributes: {
    ...sanitizeHtml.defaults.allowedAttributes,
    img: ["src", "alt", "title", "width", "height"],
    a: ["href", "name", "target", "rel"],
  },
};

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export function authorized(request: Request): boolean {
  const want = getSecret("PERENNIAL_API_TOKEN") ?? "";
  const got = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!want || !got) return false;
  const a = Buffer.from(want);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Row = typeof blogPosts.$inferSelect & { categoryName?: string | null };

/** The post shape Perennial expects. */
export function toPublic(p: Row) {
  const future = p.status === "draft" && p.publishedAt && p.publishedAt.getTime() > Date.now();
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    content: p.body,
    link: `${SITE_URL}/blog/${p.slug}`,
    status: p.status === "published" ? "publish" : future ? "future" : "draft",
    date: (p.publishedAt ?? p.createdAt).toISOString(),
    modified: p.updatedAt.toISOString(),
    metaTitle: "",
    metaDescription: p.excerpt,
    contentType: "post",
    featuredImage: p.coverImageUrl ? { src: p.coverImageUrl } : null,
    tags: [] as string[],
    categories: p.categoryName ? [p.categoryName] : [],
    author: "",
  };
}

export class BadRequest extends Error {}

/** Turn a Perennial body into blog_posts columns (only the fields present). */
export async function toColumns(b: Record<string, unknown>, existing?: Row) {
  const out: Partial<typeof blogPosts.$inferInsert> = {};
  if ("title" in b) out.title = String(b.title ?? "").trim().slice(0, 500);
  if ("content" in b) {
    out.body = sanitizeHtml(String(b.content ?? ""), sanitizeConfig);
    out.readTimeMinutes = readingTimeMinutes(out.body);
  }
  if ("slug" in b && b.slug) out.slug = slugify(String(b.slug), { lower: true, strict: true }).slice(0, 120);
  if ("metaDescription" in b) out.excerpt = String(b.metaDescription ?? "").slice(0, 320);
  if ("featuredImage" in b) {
    const src = (b.featuredImage as { src?: unknown } | null)?.src;
    out.coverImageUrl = typeof src === "string" && /^https:\/\//.test(src) ? src : null;
  }
  if ("categories" in b && Array.isArray(b.categories) && b.categories.length) {
    const name = String(b.categories[0]);
    const [cat] = await db.select().from(blogCategories).where(eq(blogCategories.name, name)).limit(1);
    if (cat) out.categoryId = cat.id;
  }
  const date = "date" in b && typeof b.date === "string" && !Number.isNaN(Date.parse(b.date)) ? new Date(b.date) : undefined;
  if ("status" in b) {
    const s = b.status;
    if (s !== "publish" && s !== "draft" && s !== "future") throw new BadRequest("status must be publish, draft or future");
    out.status = s === "publish" ? "published" : "draft";
    if (s === "publish") out.publishedAt = existing?.publishedAt ?? date ?? new Date();
    else if (s === "future") out.publishedAt = date ?? null;
  } else if (date) out.publishedAt = date;
  if (!existing) {
    if (!out.title) throw new BadRequest("title is required");
    out.slug ??= slugify(out.title, { lower: true, strict: true }).slice(0, 120);
    out.body ??= "";
    out.excerpt ??= "";
  }
  if (out.slug !== undefined && !out.slug) throw new BadRequest("slug is empty");
  return out;
}

export async function findById(id: string): Promise<Row | null> {
  const [row] = await db
    .select({ post: blogPosts, categoryName: blogCategories.name })
    .from(blogPosts)
    .leftJoin(blogCategories, eq(blogPosts.categoryId, blogCategories.id))
    .where(eq(blogPosts.id, id))
    .limit(1);
  return row ? { ...row.post, categoryName: row.categoryName } : null;
}

export async function slugTaken(slug: string, exceptId?: string): Promise<boolean> {
  const [row] = await db.select({ id: blogPosts.id }).from(blogPosts).where(eq(blogPosts.slug, slug)).limit(1);
  return !!row && row.id !== exceptId;
}
