// @ts-check

import netlify from "@astrojs/netlify";

import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField } from "astro/config";

const site = process.env.SITE_URL ?? "https://greenlioninnovations.com";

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
			// Bearer token Perennial (the blog tool) sends to /api/perennial/v1. Unset = 401.
			PERENNIAL_API_TOKEN: envField.string({
				context: "server",
				access: "secret",
				optional: true,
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
