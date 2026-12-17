import { db } from "@/lib/db";
import { blogCategories, blogPosts } from "@/lib/db/schema";
import { authorized, BadRequest, findById, json, SITE_URL, slugTaken, toColumns, toPublic } from "@/lib/perennial";
import type { APIRoute } from "astro";
import { desc, eq } from "drizzle-orm";

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  if (!authorized(request)) return json(401, { error: "Unauthorized" });
  try {
    const url = new URL(request.url);
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit")) || 100));
    const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
    let slug = url.searchParams.get("slug");
    const link = url.searchParams.get("url");
    if (!slug && link) {
      const m = link.replace(/\/+$/, "").match(/\/blog\/([^/?#]+)$/);
      if (!m || !link.startsWith(SITE_URL)) return json(200, []);
      slug = m[1];
    }
    const base = db
      .select({ post: blogPosts, categoryName: blogCategories.name })
      .from(blogPosts)
      .leftJoin(blogCategories, eq(blogPosts.categoryId, blogCategories.id));
    const rows = await (slug ? base.where(eq(blogPosts.slug, slug)) : base).orderBy(desc(blogPosts.createdAt)).limit(limit).offset(offset);
    return json(200, rows.map((r) => toPublic({ ...r.post, categoryName: r.categoryName })));
  } catch (e) {
    return json(500, { error: String((e as Error).message ?? e).slice(0, 300) });
  }
};

export const POST: APIRoute = async ({ request }) => {
  if (!authorized(request)) return json(401, { error: "Unauthorized" });
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const cols = await toColumns(body);
    if (await slugTaken(cols.slug!)) return json(409, { error: `slug "${cols.slug}" is already used` });
    const [row] = await db.insert(blogPosts).values(cols as typeof blogPosts.$inferInsert).returning({ id: blogPosts.id });
    return json(201, toPublic((await findById(row.id))!));
  } catch (e) {
    if (e instanceof BadRequest || e instanceof SyntaxError) return json(400, { error: e.message });
    return json(500, { error: String((e as Error).message ?? e).slice(0, 300) });
  }
};
