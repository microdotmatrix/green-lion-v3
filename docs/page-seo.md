# Page SEO

| Page                                                                              | Where to edit                                        |
| --------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Product or product category                                                       | Open the item in Admin and expand **Page SEO**.      |
| Blog post                                                                         | Expand **Page SEO** below the cover image.           |
| Home, About, Products, Catalog, Services, Blog, Contact, Quote or a blog category | Open **Admin → SEO → Page SEO** and select the page. |

All service cards share `/services`. The Services admin screen links to its SEO editor.

Empty fields use the existing page or site defaults. A custom title replaces the full title, including any brand suffix. OG images accept a full HTTP or HTTPS URL or a site path beginning with `/`. Canonical URLs must be absolute.

**Noindex** removes a page from the sitemap. A canonical pointing elsewhere also removes the original URL. Site-wide indexing restrictions always apply. Public page and sitemap caches can delay changes.

## FAQs

Enter plain text in pairs. Answers can span several lines.

```text
Q: How do I request a quote?
A: Use the quote form.

Q: What should I include?
A: Include the product SKU and quantity.
```

The page shows the questions and answers below the main content and uses the same text for FAQPage JSON-LD.

## Review and release

Run `node --test tests/migrations.test.mjs tests/seo.test.mjs` to check the migration order, public routes, admin saves and sitemap in temporary databases. The tests need no live credentials.

Public previews work before the database migration. Pages use existing defaults. The affected content editors show a notice and block saves until the database is ready.

Run `pnpm db:migrate` against the review database to test editing. After approval, use the same command from the reviewed release against the production database. Check the target in `DATABASE_URL` first. The SEO migration is `0013_page_seo`. Refresh after a minute if the notice remains.

The migration command recognizes the existing Neon installation by its exact table, column, constraint and index definitions. If the Drizzle history is empty and the schema matches `0012`, it records that starting point. It also restores the missing sample request sequence above existing request numbers. It leaves existing sequences and account approvals unchanged. A mismatch stops the import. New databases and databases with a recorded history use the regular Drizzle migrations.

The sitemap combines database timestamps with the last Git change to each static route. Builds without Git history use the source file timestamp. Keep the public static route list in `src/lib/seo/routes.ts` current when adding or removing pages.
