import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { blogCategories, staticPageSeo } from "@/lib/db/schema";
import { pageSeoSchema } from "@/lib/seo/page-seo";
import { isStaticPage, staticPages } from "@/lib/seo/routes";
import { getPageColumns } from "@/lib/seo/storage";
import { invalidateStaticPageSeo } from "@/lib/seo/static-pages";

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

// Other content types save SEO along with the content in their existing editors.
export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user || !locals.session)
    return json({ error: "Unauthorized" }, 401);
  if (!locals.user.approved) return json({ error: "Approval required" }, 403);

  const columns = await getPageColumns();
  const [pages, categories] = await Promise.all([
    columns.ready ? db.select().from(staticPageSeo) : [],
    db
      .select(columns.blogCategories)
      .from(blogCategories)
      .orderBy(blogCategories.name),
  ]);
  return json([
    ...Object.entries(staticPages).map(([path, label]) => ({
      path,
      label,
      seo: pages.find((page) => page.path === path)?.seo ?? {},
    })),
    ...categories.map(({ name, slug, seo }) => ({
      path: `/blog/category/${slug}`,
      label: `Blog · ${name}`,
      seo: seo ?? {},
    })),
  ]);
};

const updateSchema = z
  .object({ path: z.string().max(500), seo: pageSeoSchema })
  .strict();

export const PUT: APIRoute = async ({ request, locals }) => {
  if (!locals.user || !locals.session)
    return json({ error: "Unauthorized" }, 401);
  if (!locals.user.approved) return json({ error: "Approval required" }, 403);

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return json({ error: parsed.error.issues[0].message }, 400);

  const { path, seo } = parsed.data;
  if (isStaticPage(path)) {
    await db
      .insert(staticPageSeo)
      .values({ path, seo })
      .onConflictDoUpdate({
        target: staticPageSeo.path,
        set: { seo, updatedAt: new Date() },
      });
    invalidateStaticPageSeo();
  } else {
    const slug = /^\/blog\/category\/([^/]+)$/.exec(path)?.[1];
    if (!slug) return json({ error: "Unknown page" }, 400);
    const [updated] = await db
      .update(blogCategories)
      .set({ seo })
      .where(eq(blogCategories.slug, slug))
      .returning({ id: blogCategories.id });
    if (!updated) return json({ error: "Category not found" }, 404);
  }

  return json({ path, seo });
};
