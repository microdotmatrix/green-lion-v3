// @ts-check

import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { staticPages } from "./src/lib/seo/routes.ts";
import netlify from "@astrojs/netlify";

import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField } from "astro/config";

const site = process.env.SITE_URL ?? "https://greenlioninnovations.com";

// Resolve source dates once at build time. Exported source trees may have no Git history.
const pageDates = Object.fromEntries(
	Object.keys(staticPages).map((route) => {
		const base = route === "/" ? "src/pages/index" : "src/pages" + route;
		const file = existsSync(base + ".astro")
			? base + ".astro"
			: base + "/index.astro";
		const commit = spawnSync("git", ["log", "-1", "--format=%cI", "--", file], {
			encoding: "utf8",
		});
		return [route, commit.stdout?.trim() || statSync(file).mtime.toISOString()];
	}),
);

// https://astro.build/config
export default defineConfig({
	site,
	integrations: [
		react({
			babel: {
				plugins: ["babel-plugin-react-compiler"],
			},
		}),
	],

	vite: {
		define: { __STATIC_PAGE_DATES__: pageDates },
		plugins: [tailwindcss()],
		optimizeDeps: {
			include: [
				"cmdk",
				"@tiptap/react",
				"@tiptap/react/menus",
				"@tiptap/starter-kit",
				"@tiptap/extension-file-handler",
				"@tiptap/extension-image",
				"@tiptap/extension-link",
				"@tiptap/extension-placeholder",
				"@uploadthing/react",
				"react-image-crop",
				"heic-to/csp",
			],
		},
	},

	adapter: netlify(),
	output: "server",
	env: {
		schema: {
			DATABASE_URL: envField.string({ context: "server", access: "public" }),
			BETTER_AUTH_SECRET: envField.string({
				context: "server",
				access: "secret",
			}),
			BETTER_AUTH_URL: envField.string({ context: "server", access: "public" }),
			RESEND_API_KEY: envField.string({
				context: "server",
				access: "secret",
			}),
			SITE_URL: envField.string({
				context: "client",
				access: "public",
				optional: true,
				default: "https://greenlioninnovations.com",
			}),
		},
	},
});
