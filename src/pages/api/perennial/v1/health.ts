import { authorized, json, SITE_URL } from "@/lib/perennial";
import type { APIRoute } from "astro";

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  if (!authorized(request)) return json(401, { error: "Unauthorized" });
  return json(200, {
    ok: true,
    name: "Green Lion Innovations",
    apiVersion: "1.0",
    siteUrl: SITE_URL,
    capabilities: { posts: true, pages: false, taxonomy: false, authors: false, redirects: false, media: "url-only" },
  });
};
