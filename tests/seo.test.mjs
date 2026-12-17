import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { dev } from "astro";
import { drizzle } from "drizzle-orm/pglite";

const { PGlite } = createRequire(import.meta.resolve("drizzle-orm"))(
  "@electric-sql/pglite",
);
const site = "https://gli.example";
const product = "/products/tools-widgets/gl%20x%232";
const category = "/products/tools-widgets";
const faq =
  "Q: Can I request a sample?\r\nA: Yes.\r\nContact us.\r\n\r\nQ: How soon?\nA: Ask our team.";
const seo = {
  metaTitle: "Custom page title",
  metaDescription: "A search description.",
  ogImageUrl: "/share.jpg",
  canonicalUrl: "",
  noindex: false,
  faq,
};

// Run the actual routes and middleware on loopback with an isolated database.
// Only the test server has this Vite plugin. No external account is needed.
const fixtures = {
  name: "seo-fixtures",
  enforce: "pre",
  resolveId(source) {
    if (source === "@/lib/db") return "\0seo-test-db";
    if (source === "@/lib/auth") return "\0seo-test-auth";
  },
  load(id) {
    if (id === "\0seo-test-db")
      return "export const db = globalThis.__seoTestDb";
    if (id === "\0seo-test-auth")
      return `
      export const auth = { api: { getSession({ headers }) {
        const role = headers.get("x-fixture-user");
        if (!role) return null;
        return { user: { id: "writer", approved: role === "approved" }, session: { id: "session" } };
      } } };
    `;
  },
};

test(
  "page SEO, structured data and crawl coverage",
  { timeout: 120_000 },
  async (t) => {
    const client = new PGlite();
    const db = drizzle(client);
    db.batch = (queries) => Promise.all(queries);
    globalThis.__seoTestDb = db;
    let server;
    t.after(async () => {
      await server?.stop();
      await client.close();
      delete globalThis.__seoTestDb;
    });

    // Only install the tables used by the public site and its editors.
    const migrate = async (tag) =>
      client.exec(await readFile(`drizzle/${tag}.sql`, "utf8"));
    for (const tag of [
      "0000_real_lilith",
      "0001_smart_cargill",
      "0004_brave_rockslide",
      "0005_easy_jack_flag",
      "0007_amused_psynapse",
      "0008_wealthy_martin_li",
      "0009_special_joseph",
    ])
      await migrate(tag);
    await client.exec(`
    INSERT INTO "user" (id, name, email) VALUES ('writer', 'Test Writer', 'writer@gli.example');
    INSERT INTO services (id,title,description) VALUES ('cnc','Machining','Details'),('pkg','Packaging','More details');
    INSERT INTO categories (id,name) VALUES ('widgets','Tools & Widgets');
    INSERT INTO products (id,category_id,sku,name,description,images) VALUES
      ('sample','widgets','GL x#2','Widget','Sample product.','["/widget.jpg"]'),
      ('hidden',null,'OTHER','Unassigned','Not routable.','[]');
    INSERT INTO blog_categories (id,name,slug) VALUES ('news','News','news'),('empty','Empty','empty');
    INSERT INTO blog_posts (id,title,slug,category_id,author_id,body,excerpt,status,published_at,updated_at) VALUES
      ('one','An article','article','news','writer','<p>Body</p>','Intro','published','2026-01-01','2026-04-07'),
      ('two','Legacy','legacy',null,null,'<p>Text</p>','Legacy','published',null,'2026-02-02'),
      ('draft','Draft','draft','empty',null,'<p>Draft</p>','Draft','draft',null,'2026-05-01');
  `);

    Object.assign(process.env, {
      SITE_URL: site,
      DATABASE_URL: "postgres://test:test@db.invalid/seo",
      BETTER_AUTH_SECRET: "test-only-secret-for-isolated-astro-fixtures",
      BETTER_AUTH_URL: site,
      RESEND_API_KEY: "re_offline",
    });
    const { default: config } = await import("../astro.config.mjs");
    const start = () =>
      dev({
        ...config,
        configFile: false,
        adapter: undefined,
        site,
        logLevel: "error",
        server: { host: "127.0.0.1", port: 0, open: false },
        vite: { ...config.vite, plugins: [fixtures, ...config.vite.plugins] },
      });
    server = await start();
    let origin = `http://127.0.0.1:${server.address.port}`;
    function request(path, { body, role, method } = {}) {
      return fetch(origin + path, {
        method: method ?? (body ? "PUT" : "GET"),
        redirect: "manual",
        headers: {
          Connection: "close",
          ...(role && { "x-fixture-user": role }),
          ...(body && { "Content-Type": "application/json" }),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    }
    async function html(path) {
      const response = await request(path);
      assert.equal(response.status, 200, path);
      return response.text();
    }
    const put = (path, body) =>
      request("/api/admin/" + path, { role: "approved", body });
    await t.test(
      "unmigrated previews serve public defaults and block unavailable saves",
      async () => {
        const xml = await html("/sitemap.xml");
        const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)];
        assert.equal(urls.length, 13);
        for (const [, url] of urls) {
          const text = await html(new URL(url).pathname);
          assert.ok(text.includes(`rel="canonical" href="${url}"`));
        }
        for (const endpoint of [
          "page-seo",
          "products/sample",
          "categories",
          "categories/widgets",
          "services",
          "services/cnc",
          "blog-posts/one",
          "blog-categories",
        ]) {
          const response = await request("/api/admin/" + endpoint, {
            role: "approved",
          });
          assert.ok(response.ok, endpoint);
          await response.json();
        }
        assert.equal((await put("products/sample", { seo })).status, 503);
        assert.equal((await put("page-seo", { path: "/", seo })).status, 503);
      },
    );

    await server.stop();
    await migrate("0013_page_seo");
    server = await start();
    origin = `http://127.0.0.1:${server.address.port}`;

    const graph = (text) =>
      JSON.parse(
        text.match(
          /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
        )[1],
      )["@graph"];
    const node = (text, type) =>
      graph(text).find((item) => item["@type"] === type);

    await t.test(
      "robots points to the direct sitemap and leaves public pages open",
      async () => {
        const robots = await html("/robots.txt");
        assert.match(robots, /^User-agent: \*$/m);
        assert.ok(robots.includes("Sitemap: " + site + "/sitemap.xml"));
        assert.doesNotMatch(
          robots,
          /GPTBot|ClaudeBot|PerplexityBot|Google-Extended/i,
        );
        assert.deepEqual(robots.match(/^Disallow: .+$/gm), [
          "Disallow: /admin",
          "Disallow: /api",
          "Disallow: /signin",
          "Disallow: /signup",
        ]);
      },
    );

    await t.test(
      "all public URLs have a lastmod and return matching canonical pages",
      async () => {
        const xml = await html("/sitemap.xml");
        const urls = [
          ...xml.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g),
        ];
        const expected = [
          "/",
          "/about",
          "/products",
          "/catalog",
          "/services",
          "/blog",
          "/contact",
          "/quote",
          product,
          category,
          "/blog/article",
          "/blog/legacy",
          "/blog/category/news",
        ];
        assert.equal(xml.match(/<url>/g).length, expected.length);
        assert.deepEqual(
          urls.map(([, loc]) => loc).sort(),
          expected.map((path) => site + path).sort(),
        );
        for (const [, loc, date] of urls) {
          assert.ok(Number.isFinite(Date.parse(date)));
          const page = await html(new URL(loc).pathname);
          assert.ok(page.includes(`rel="canonical" href="${loc}"`), loc);
          assert.ok(!node(page, "FAQPage"));
        }
        assert.ok(
          xml.includes("/blog/article</loc><lastmod>2026-04-07T00:00:00.000Z"),
        );
        assert.equal((await request("/blog/draft")).status, 404);
        assert.equal(await html("/sitemap-0.xml"), xml);
      },
    );

    await t.test(
      "preserves product data and emits absolute breadcrumbs and article facts",
      async () => {
        const page = await html(product);
        const item = node(page, "Product");
        assert.equal(
          node(page, "Organization").logo,
          site + "/android-chrome-512x512.png",
        );
        assert.equal(item.name, "Widget");
        assert.equal(item.sku, "GL x#2");
        assert.equal(item.brand.name, "Green Lion Innovations");
        assert.equal(item.description, "Sample product.");
        assert.deepEqual(item.image, [site + "/widget.jpg"]);
        for (const [path, steps] of [
          [category, ["/", "/products", category]],
          [product, ["/", "/products", category, product]],
        ]) {
          const list = node(await html(path), "BreadcrumbList").itemListElement;
          assert.deepEqual(
            list.map((step) => [step.position, step.item]),
            steps.map((step, index) => [index + 1, site + step]),
          );
        }
        const article = node(await html("/blog/article"), "Article");
        assert.equal(article.headline, "An article");
        assert.equal(article.author.name, "Test Writer");
        assert.equal(article.datePublished, "2026-01-01T00:00:00.000Z");
        assert.equal(article.dateModified, "2026-04-07T00:00:00.000Z");
      },
    );

    await t.test(
      "requires approval, rejects unknown pages, unsafe URLs and incomplete answers",
      async () => {
        for (const [role, status] of [
          [undefined, 401],
          ["pending", 403],
        ]) {
          assert.equal(
            (await request("/api/admin/page-seo", { role })).status,
            status,
          );
          assert.equal(
            (
              await request("/api/admin/page-seo", {
                role,
                body: { path: "/", seo },
              })
            ).status,
            status,
          );
        }
        for (const path of ["/admin", "/services/cnc", "/signin", product]) {
          assert.equal((await put("page-seo", { path, seo })).status, 400);
        }
        for (const invalid of [
          { canonicalUrl: "javascript:alert(1)" },
          { ogImageUrl: "//other.example/image" },
          { faq: "Q: Missing answer" },
          { noindex: "true" },
        ]) {
          assert.equal(
            (await put("page-seo", { path: "/", seo: invalid })).status,
            400,
          );
          assert.equal(
            (await put("products/sample", { seo: invalid })).status,
            400,
          );
        }
      },
    );

    await t.test(
      "a service edit updates the one shared sitemap entry",
      async () => {
        const serviceDate = async () => {
          const xml = await html("/sitemap.xml");
          assert.ok(!xml.includes("/services/"));
          return Date.parse(xml.match(/\/services<\/loc><lastmod>([^<]+)/)[1]);
        };
        const before = await serviceDate();
        const changed = await put("services/cnc", {
          description: "Updated machining services.",
        });
        assert.equal(changed.status, 200);
        assert.ok((await serviceDate()) > before);
        assert.ok(
          (await html("/services")).includes("Updated machining services."),
        );
      },
    );

    await t.test(
      "publishing on creation sets a date and keeps SEO separate from the excerpt",
      async () => {
        const response = await request("/api/admin/blog-posts", {
          role: "approved",
          method: "POST",
          body: {
            title: "Published today",
            body: "<p>Content</p>",
            excerpt: "Card text",
            seo,
            status: "published",
          },
        });
        assert.equal(response.status, 201);
        const post = await response.json();
        assert.ok(post.publishedAt);
        assert.equal(post.excerpt, "Card text");
        assert.equal(post.seo.metaDescription, seo.metaDescription);
        assert.ok(
          (await html("/sitemap.xml")).includes("/blog/published-today</loc>"),
        );
        const page = await html("/blog/published-today");
        assert.equal(node(page, "Article").datePublished, post.publishedAt);
        assert.ok(page.includes('property="og:type" content="article"'));
      },
    );

    await t.test(
      "editors save metadata, visible FAQs and sitemap exclusions",
      async () => {
        for (const [path, route] of [
          [product, "products/sample"],
          [category, "categories/widgets"],
          ["/blog/article", "blog-posts/one"],
          ["/blog/category/news", "page-seo"],
          ["/services", "page-seo"],
        ]) {
          const body = {
            seo: { ...seo, noindex: true },
            ...(route === "page-seo" && { path }),
          };
          assert.equal((await put(route, body)).status, 200, route);
          const page = await html(path);
          assert.ok(page.includes("<title>Custom page title</title>"));
          assert.ok(
            page.includes('name="description" content="A search description."'),
          );
          assert.ok(
            page.includes(`property="og:image" content="${site}/share.jpg"`),
          );
          assert.ok(page.includes('name="robots" content="noindex, follow"'));
          assert.ok(page.includes("Can I request a sample?</summary>"));
          const pairs = node(page, "FAQPage").mainEntity;
          assert.equal(pairs.length, 2);
          assert.equal(pairs[0].acceptedAnswer.text, "Yes.\r\nContact us.");
          assert.ok(
            !(await html("/sitemap.xml")).includes(
              "<loc>" + site + path + "</loc>",
            ),
          );
        }
      },
    );

    await t.test(
      "escapes embedded JSON, honors canonicals, and restores defaults after reset",
      async () => {
        const answer = "</script><script>alert(1)</script>";
        const path = "/services";
        assert.equal(
          (
            await put("page-seo", {
              path,
              seo: {
                canonicalUrl: site + "/other",
                faq: "Q: Safe?\nA: " + answer,
              },
            })
          ).status,
          200,
        );
        const page = await html(path + "/");
        assert.ok(!page.includes(answer));
        assert.equal(
          node(page, "FAQPage").mainEntity[0].acceptedAnswer.text,
          answer,
        );
        assert.ok(page.includes(`rel="canonical" href="${site}/other"`));
        assert.ok(
          !(await html("/sitemap.xml")).includes(
            "<loc>" + site + path + "</loc>",
          ),
        );
        assert.equal((await put("page-seo", { path, seo: {} })).status, 200);
        const reset = await html(path);
        assert.ok(
          reset.includes("<title>Services | Green Lion Innovations</title>"),
        );
        assert.ok(!node(reset, "FAQPage"));
        assert.ok(
          (await html("/sitemap.xml")).includes(
            "<loc>" + site + path + "</loc>",
          ),
        );
      },
    );

    await t.test(
      "page overrides cannot enable indexing when the site blocks it",
      async () => {
        const response = await put("seo-settings", {
          robotsIndex: false,
          robotsFollow: false,
        });
        assert.ok(response.ok);
        assert.equal(
          (
            await put("page-seo", {
              path: "/services",
              seo: { noindex: false },
            })
          ).status,
          200,
        );
        const page = await html("/services");
        assert.ok(page.includes('name="robots" content="noindex, nofollow"'));
        assert.ok(!(await html("/sitemap.xml")).includes("<url>"));
      },
    );
  },
);
