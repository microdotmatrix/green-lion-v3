import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { chromium } from "playwright";
import tailwindcss from "@tailwindcss/vite";

const requireAstro = createRequire(import.meta.resolve("astro"));
const { createServer } = await import(requireAstro.resolve("vite"));
const sharp = requireAstro("sharp");
const fixture = resolve("tests/fixtures/admin-photos");

test(
  "admin photo editing in a real browser",
  { timeout: 120_000 },
  async (t) => {
    const server = await createServer({
      configFile: false,
      plugins: [tailwindcss()],
      resolve: {
        alias: [
          {
            find: "@/lib/uploadthing",
            replacement: resolve(fixture, "uploadthing.js"),
          },
          { find: "@", replacement: resolve("src") },
        ],
      },
      server: { host: "127.0.0.1", port: 0 },
      logLevel: "error",
    });
    t.after(() => server.close());
    await server.listen();
    const browser = await chromium.launch({
      // Set PLAYWRIGHT_CHANNEL=chrome to use an existing Chrome installation.
      ...(process.env.PLAYWRIGHT_CHANNEL
        ? { channel: process.env.PLAYWRIGHT_CHANNEL }
        : {}),
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(15_000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const base = `${server.resolvedUrls.local[0]}tests/fixtures/admin-photos/`;
    const png = await sharp({
      create: {
        width: 4000,
        height: 3000,
        channels: 3,
        background: { r: 35, g: 125, b: 60 },
      },
    })
      .png()
      .toBuffer();
    const photo = { name: "camera.png", mimeType: "image/png", buffer: png };
    async function reset(query = "") {
      await page.goto(base + query);
      await page.getByRole("button", { name: "Save sample" }).waitFor();
    }
    async function ready() {
      await page.waitForFunction(() => {
        const button = [...document.querySelectorAll("button")].find(
          (b) => b.textContent === "Use photo",
        );
        return button && !button.disabled;
      });
    }
    async function usePhoto() {
      await ready();
      await page
        .getByRole("button", { name: "Use photo", exact: true })
        .click();
    }
    async function saved() {
      await page.waitForFunction(
        () => !document.querySelector('[aria-label="Photo editor"]'),
      );
    }

    await t.test(
      "large camera image is cropped and encoded before uploading",
      async () => {
        await reset();
        await page.locator('input[type="file"]').setInputFiles({
          ...photo,
          buffer: Buffer.concat([png, Buffer.alloc(5 * 1024 * 1024)]),
        });
        await ready();
        assert.equal(
          await page.getByRole("button", { name: "Save sample" }).isDisabled(),
          true,
        );
        assert.equal(await page.evaluate(() => window.uploadAttempts || 0), 0);
        await usePhoto();
        await saved();
        const [upload] = await page.evaluate(() => window.uploadedPhotos);
        assert.equal(upload.type, "image/webp");
        assert.equal(upload.name, "camera.webp");
        assert.equal(upload.width, 1600);
        assert.equal(upload.height, 1600);
        assert.ok(upload.size < 4 * 1024 * 1024);
        assert.equal(
          await page.getByRole("button", { name: "Save sample" }).isEnabled(),
          true,
        );
      },
    );

    await t.test(
      "HEIC with missing MIME type converts in Chromium",
      async () => {
        await reset();
        const { readFile } = await import("node:fs/promises");
        await page.locator('input[type="file"]').setInputFiles({
          name: "IMG_1234.HEIC",
          mimeType: "",
          buffer: await readFile(resolve(fixture, "photo.heic")),
        });
        await usePhoto();
        await saved();
        const [upload] = await page.evaluate(() => window.uploadedPhotos);
        assert.equal(upload.type, "image/webp");
        assert.equal(upload.width, 320);
        assert.equal(upload.height, 320);
      },
    );

    await t.test(
      "camera orientation, crop coordinates, alpha and JPEG fallback",
      async () => {
        await reset();
        const jpeg = await sharp({
          create: {
            width: 1200,
            height: 800,
            channels: 3,
            background: { r: 30, g: 90, b: 160 },
          },
        })
          .withMetadata({ orientation: 6 })
          .jpeg()
          .toBuffer();
        const result = await page.evaluate(
          async (bytes) => {
            const tools = window.photoTools;
            const oriented = await tools.preparePhoto(
              new File([new Uint8Array(bytes)], "portrait.jpg", {
                type: "image/jpeg",
              }),
            );
            const orientation = [oriented.width, oriented.height];
            URL.revokeObjectURL(oriented.url);
            const canvas = document.createElement("canvas");
            canvas.width = 400;
            canvas.height = 200;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "red";
            ctx.fillRect(0, 0, 200, 200);
            ctx.fillStyle = "blue";
            ctx.fillRect(200, 0, 200, 200);
            ctx.clearRect(200, 0, 10, 10);
            const blob = await new Promise((resolve) => canvas.toBlob(resolve));
            const prepared = await tools.preparePhoto(
              new File([blob], "colors.png", { type: "image/png" }),
            );
            const crop = { unit: "%", x: 50, y: 0, width: 50, height: 100 };
            const output = await tools.exportPhoto(prepared, crop);
            const bitmap = await createImageBitmap(output);
            ctx.clearRect(0, 0, 400, 200);
            ctx.drawImage(bitmap, 0, 0);
            const pixel = [...ctx.getImageData(100, 100, 1, 1).data];
            const alpha = ctx.getImageData(0, 0, 1, 1).data[3];
            const native = HTMLCanvasElement.prototype.toBlob;
            HTMLCanvasElement.prototype.toBlob = function (cb, type, quality) {
              return native.call(
                this,
                cb,
                type === "image/webp" ? "image/png" : type,
                quality,
              );
            };
            const fallback = await tools.exportPhoto(prepared, crop);
            HTMLCanvasElement.prototype.toBlob = native;
            URL.revokeObjectURL(prepared.url);
            bitmap.close();
            return {
              orientation,
              pixel,
              alpha,
              fallback: { type: fallback.type, name: fallback.name },
            };
          },
          [...jpeg],
        );
        assert.deepEqual(result.orientation, [800, 1200]);
        assert.ok(
          result.pixel[2] > 240 && result.pixel[0] < 10,
          "crop contains the blue half",
        );
        assert.equal(result.alpha, 0);
        assert.deepEqual(result.fallback, {
          type: "image/jpeg",
          name: "colors.jpg",
        });
      },
    );

    await t.test(
      "batch retry, cancellation and editing preserve existing photos",
      async () => {
        await reset();
        await page
          .locator('input[type="file"]')
          .setInputFiles([photo, { ...photo, name: "second.png" }]);
        await usePhoto();
        await page.getByText("Crop photo · 2 of 2").waitFor();
        await ready();
        await page.evaluate(() => {
          window.failNextUpload = true;
        });
        await usePhoto();
        await page.getByText("Simulated upload failure. Try again.").waitFor();
        assert.equal(
          await page.getByRole("img", { name: "Inbound sample photo" }).count(),
          1,
        );
        await usePhoto();
        await saved();
        assert.equal(
          await page.getByRole("img", { name: "Inbound sample photo" }).count(),
          2,
        );
        const before = await page.getByLabel("Photo URLs").textContent();
        await page
          .getByRole("button", { name: "Edit photo 1", exact: true })
          .click();
        await ready();
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        assert.equal(await page.getByLabel("Photo URLs").textContent(), before);
        await page
          .getByRole("button", { name: "Edit photo 1", exact: true })
          .click();
        await usePhoto();
        await saved();
        const after = JSON.parse(
          await page.getByLabel("Photo URLs").textContent(),
        );
        assert.notEqual(after[0], JSON.parse(before)[0]);
        assert.equal(after[1], JSON.parse(before)[1]);
        assert.equal(after.length, 2);
      },
    );

    await t.test(
      "five-photo limit, invalid files and cancellation",
      async () => {
        await reset();
        await page.locator('input[type="file"]').setInputFiles(
          Array.from({ length: 6 }, (_, i) => ({
            ...photo,
            name: `${i}.png`,
          })),
        );
        await page.getByText("You can add up to 5 photos in total.").waitFor();
        assert.equal(await page.getByLabel("Photo editor").count(), 0);
        await page
          .locator('input[type="file"]')
          .setInputFiles({ ...photo, buffer: Buffer.alloc(31 * 1024 * 1024) });
        await page.getByText("Choose a photo no larger than 30 MB.").waitFor();
        await page.locator('input[type="file"]').setInputFiles({
          name: "broken.heic",
          mimeType: "image/heic",
          buffer: Buffer.from("invalid"),
        });
        await page
          .getByText("Could not convert this HEIC photo.", { exact: false })
          .waitFor();
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        await page
          .locator('input[type="file"]')
          .setInputFiles([photo, { ...photo, name: "second.png" }]);
        await usePhoto();
        await page.getByText("Crop photo · 2 of 2").waitFor();
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        assert.equal(
          await page.getByRole("img", { name: "Inbound sample photo" }).count(),
          1,
        );
        assert.equal(
          await page.getByRole("button", { name: "Save sample" }).isEnabled(),
          true,
        );
      },
    );

    await t.test(
      "shared uploader, mobile layout and keyboard crop controls",
      async () => {
        await reset("?shared");
        await page.setViewportSize({ width: 375, height: 812 });
        await page.locator('input[type="file"]').setInputFiles(photo);
        await ready();
        await page.getByRole("radio", { name: "Square", exact: true }).click();
        const selection = page.locator(".ReactCrop__crop-selection");
        await selection.focus();
        await page.keyboard.press("ArrowLeft");
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        if (process.env.PHOTO_SCREENSHOT)
          await page.screenshot({
            path: process.env.PHOTO_SCREENSHOT,
            fullPage: true,
          });
        await usePhoto();
        await saved();
        await page.getByRole("button", { name: "Edit image" }).click();
        await ready();
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        assert.equal(
          await page
            .getByRole("img", { name: "Selected", exact: true })
            .count(),
          1,
        );
      },
    );
    await t.test(
      "new-sample drawer blocks closing during editing and recovers after resize",
      async () => {
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto(base + "?dialog");
        await page.getByLabel("Device photos").setInputFiles(photo);
        await ready();
        assert.equal(
          await page
            .getByRole("button", { name: "Finish photo editing…" })
            .isDisabled(),
          true,
        );
        await page.keyboard.press("Escape");
        assert.equal(await page.getByLabel("Photo editor").count(), 1);
        assert.equal(
          await page
            .getByLabel("Photo editor")
            .getAttribute("data-vaul-no-drag"),
          "true",
        );
        await page.setViewportSize({ width: 1100, height: 900 });
        await page
          .getByRole("button", { name: "Create Sample", exact: true })
          .waitFor();
        assert.equal(
          await page
            .getByRole("button", { name: "Create Sample", exact: true })
            .isEnabled(),
          true,
        );
        await page.getByLabel("Device photos").setInputFiles(photo);
        await ready();
        await page
          .getByLabel("Photo editor")
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
        assert.equal(
          await page
            .getByRole("button", { name: "Create Sample", exact: true })
            .isEnabled(),
          true,
        );
      },
    );
    assert.deepEqual(errors, []);
  },
);
