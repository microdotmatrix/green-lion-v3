CREATE TABLE "static_page_seo" (
	"path" text PRIMARY KEY NOT NULL,
	"seo" jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blog_categories" ADD COLUMN "seo" jsonb;--> statement-breakpoint
ALTER TABLE "blog_categories" ADD COLUMN "updated_at" timestamp;--> statement-breakpoint
ALTER TABLE "blog_posts" ADD COLUMN "seo" jsonb;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "seo" jsonb;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "updated_at" timestamp;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "seo" jsonb;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "updated_at" timestamp;