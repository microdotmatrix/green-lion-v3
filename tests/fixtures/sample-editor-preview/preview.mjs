import { createRequire } from "node:module";
import { resolve } from "node:path";
import { chromium } from "playwright";
import tailwindcss from "@tailwindcss/vite";
const requireAstro = createRequire(import.meta.resolve("astro"));
const { createServer } = await import(requireAstro.resolve("vite"));
const sharp = requireAstro("sharp");
const dir = resolve("tests/fixtures/sample-editor-preview");
const colors = {
  a: [35, 125, 60],
  b: [60, 80, 140],
  c: [150, 90, 40],
  d: [90, 90, 90],
  e: [120, 40, 80],
};
for (const [name, [r, g, b]] of Object.entries(colors))
  await sharp({
    create: {
      width: 1200,
      height: name === "b" ? 800 : 1200,
      channels: 3,
      background: { r, g, b },
    },
  })
    .png()
    .toFile(`${dir}/${name}.png`);
const server = await createServer({
  configFile: false,
  plugins: [tailwindcss()],
  resolve: {
    alias: [
      {
        find: "@/lib/uploadthing",
        replacement: resolve("tests/fixtures/admin-photos/uploadthing.js"),
      },
      { find: "@", replacement: resolve("src") },
    ],
  },
  server: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
await server.listen();
const base = `${server.resolvedUrls.local[0]}tests/fixtures/sample-editor-preview/`;
const browser = await chromium.launch();
const shots = JSON.parse(process.argv[2] || "[]");
for (const { name, w, h, query = "", scroll = 0, hover } of shots) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(base + query);
  await page.getByRole("heading", { name: "Device photos" }).waitFor();
  await page.waitForTimeout(600);
  if (scroll)
    await page
      .locator("[data-slot=sidebar-inset] > main")
      .evaluate((el, y) => el.scrollTo(0, y), scroll);
  if (hover) await page.locator(hover).hover();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `/tmp/shot-${name}.png` });
  console.log(name, errors.length ? errors : "ok");
  await page.close();
}
await browser.close();
await server.close();
