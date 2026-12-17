import { getPageColumns } from "@/lib/seo/storage";
import { auth } from "@/lib/auth";
import { defineMiddleware } from "astro:middleware";

export const onRequest = defineMiddleware(async (context, next) => {
  // Skip auth check on prerendered pages - headers aren't available at build time
  if (context.isPrerendered) {
    context.locals.user = null;
    context.locals.session = null;
    return next();
  }

  const url = new URL(context.request.url);
  const pathname = url.pathname;

  // Skip expensive session lookups for static assets.
  // (In dev, these can still be routed through middleware.)
  if (pathname.startsWith("/_astro/")) {
    return next();
  }

  const isAdminApi = pathname.startsWith("/api/admin");
  const isAdminPage = pathname.startsWith("/admin");

  // Only admin routes need auth context today.
  if (!isAdminApi && !isAdminPage) {
    return next();
  }

  const isAuthed = await auth.api.getSession({
    headers: context.request.headers,
  });

  if (isAuthed) {
    context.locals.user = isAuthed.user;
    context.locals.session = isAuthed.session;
  } else {
    context.locals.user = null;
    context.locals.session = null;
  }

  if (isAdminApi) {
    if (!isAuthed?.user || !isAuthed?.session) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (!isAuthed.user.approved) {
      return new Response(JSON.stringify({ error: "Approval required" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Older databases can preview these screens but cannot persist the new columns.
    if (
      !["GET", "HEAD", "OPTIONS"].includes(context.request.method) &&
      /^\/api\/admin\/(products|categories|services|blog-posts|blog-categories|page-seo)(\/|$)/.test(
        pathname,
      ) &&
      !(await getPageColumns()).ready
    ) {
      return Response.json(
        { error: "Saving content requires the page SEO database migration." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  if (isAdminPage) {
    if (!isAuthed?.user || !isAuthed?.session) {
      const redirect = new URL(
        `/signin?redirect=${encodeURIComponent(pathname)}`,
        url,
      );
      return Response.redirect(redirect, 302);
    }

    if (!isAuthed.user.approved) {
      const redirect = new URL("/signin?pending=1", url);
      return Response.redirect(redirect, 302);
    }
  }

  return next();
});
