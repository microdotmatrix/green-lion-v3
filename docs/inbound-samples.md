# Inbound samples

Open **Business → Inbound Samples** in the admin sidebar (`/admin/inbound-samples`). All approved admin users can receive, edit, and review samples, consistent with existing admin access.

## Setup

Apply `drizzle/0011_inbound_samples.sql` through the normal migration workflow before using this module:

```sh
pnpm db:migrate
```

This uses `DATABASE_URL` from `.env.local`. The migration adds only the inbound samples table, its constraints, and indexes. It has not been applied to the configured Neon database during development.

Photo uploads use the existing authenticated UploadThing `imageUploader` and require `UPLOADTHING_TOKEN`. A sample supports up to five optional photos; the first is primary. Source files can be up to 30 MB each, including iPhone HEIC/HEIF photos. Removing or replacing a photo detaches the old URL from the sample; it does not delete the stored upload.

## Photo editing

Choose device photos to open an inline crop editor. New sample photos start with a square crop for listings. Choose **Original** to keep the original proportions or **Free** for an unrestricted crop. Drag the selection or its edges; keyboard users can focus the selection and use arrow keys. **Reset crop** restores the selected shape. **Use photo** optimizes and uploads that photo, then advances to the next selected file.

Photos are processed locally in the browser before upload. HEIC decoding is loaded only when needed. Camera orientation is applied, metadata is removed, and a preview is limited to 2560 pixels on its longest edge. The final crop is at most 1600 pixels on its longest edge, without enlargement, encoded as WebP at 84% quality (JPEG when the browser cannot encode WebP), and checked against the existing 4 MB upload limit. JPEG, PNG, WebP, AVIF, GIF, HEIC, and HEIF inputs are supported. Animated inputs produce a still image. Images over 64 megapixels are rejected.

Use **Edit** on an existing photo to crop it again. The previous photo stays attached until the replacement uploads successfully. Its position, including primary status, is preserved. Save the sample to persist the replacement. Cancel discards the current and remaining selections but keeps photos already uploaded in the form. Failed uploads retain the crop for retry. Sample creation, saving, and closing the new-sample dialog are blocked while the editor is active.

The same editor is available in the shared image fields for products, categories, blog covers, team members, clients, and case studies. These start with the original proportions. URL and product-image selection still work without rewriting those images. Editing an externally hosted image requires its host to allow browser access (CORS); otherwise download it and select the local file. Existing stored images are not automatically migrated.

## Workflow

1. Choose **New Sample** to open the shared responsive dialog (a bottom drawer on mobile). Enter the manufacturer and part number, and optionally add a photo, capacity, voltage, and notes/specifications. Creating the sample closes the dialog and refreshes the list.
2. Move through Received, Pending evaluation, Testing, and Evaluated. Record test results in testing notes.
3. Save the Evaluated status, then choose Yes, approve or No, do not approve. The server records the signed-in reviewer and decision date. Until then, approval is awaiting decision.
4. Approved samples remain here for reference. Create catalog products manually in Products.

Uploader attribution stays with the original creator. Editing any saved sample details or evaluation evidence clears the final decision and requires a new review. A repeated, unchanged decision preserves the original reviewer and date. Clear decision reopens the decision without changing the testing status. Concurrent changes return a conflict instead of overwriting newer work.

## Verification

```sh
node --test tests/inbound-samples.test.mjs
pnpm exec playwright install chromium # once, if no browser is installed
pnpm test:photos
pnpm exec astro check
pnpm build
```

The workflow tests run the real API handlers and migration against an isolated, in-memory PostgreSQL instance using the PGlite and esbuild versions already in the lockfile. They do not load `.env.local` or connect to Neon. Coverage includes access control, input validation, attribution, decisions, filtering, concurrent writes, and database constraints.

Photo tests use real browser decoding, canvas export, crop controls, and the actual admin components with a stubbed UploadThing transport. They cover HEIC, large inputs, EXIF orientation, crop pixels, transparency, JPEG fallback, batch retries, cancellation, limits, replacement, keyboard controls, and mobile overflow. Use `PLAYWRIGHT_CHANNEL=chrome pnpm test:photos` to use an existing Chrome installation. The small HEIC fixture is a synthetic green rectangle generated locally with macOS `sips`, with no customer data.

The production build passed. Type-checking reports the six existing errors in resizable panels and catalog upload code. Desktop/mobile browser checks used an isolated local preview; an actual UploadThing upload was not exercised.
