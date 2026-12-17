import { db } from "@/lib/db";
import { blogPosts } from "@/lib/db/schema";
import { authorized, BadRequest, findById, json, slugTaken, toColumns, toPublic } from "@/lib/perennial";
import type { APIRoute } from "astro";
import { eq } from "drizzle-orm";

export const prerender = false;

const fail = (e: unknown) =>
  e instanceof BadRequest || e instanceof SyntaxError ? json(400, { error: (e as Error).message }) : json(500, { error: String((e as Error).message ?? e).slice(0, 300) });

export const GET: APIRoute = async ({ request, params }) => {
  if (!authorized(request)) return json(401, { error: "Unauthorized" });
  try {
    const row = await findById(String(params.id));
    return row ? json(200, toPublic(row)) : json(404, { error: "Not found" });
  } catch (e) {
    return fail(e);
  }
};

export const PUT: APIRoute = async ({ request, params }) => {
  if (!authorized(request)) return json(401, { error: "Unauthorized" });
  try {
    const id = String(params.id);
    const cur = await findById(id);
    if (!cur) return json(404, { error: "Not found" });
    const cols = await toColumns((await request.json()) as Record<string, unknown>, cur);
    if (cols.slug && (await slugTaken(cols.slug, id))) return json(409, { error: `slug "${cols.slug}" is already used` });
    if (Object.keys(cols).length) await db.update(blogPosts).set(cols).where(eq(blogPosts.id, id));
    return json(200, toPublic((await findById(id))!));
  } catch (e) {
    return fail(e);
  }
};

export const DELETE: APIRoute = async ({ request, params }) => {
  if (!authorized(request)) return json(401, { error: "Unauthorized" });
  try {
    const id = String(params.id);
    const deleted = await db.delete(blogPosts).where(eq(blogPosts.id, id)).returning({ id: blogPosts.id });
    return deleted.length ? json(200, { ok: true, id }) : json(404, { error: "Not found" });
  } catch (e) {
    return fail(e);
  }
};
