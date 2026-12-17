import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local", quiet: true });
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");

// The legacy installation uses Neon. Other PostgreSQL drivers keep the
// standard Drizzle Kit workflow.
if (new URL(url).hostname.endsWith(".neon.tech")) {
  const baseline = await readFile(
    new URL("baseline-0012.sql", import.meta.url),
    "utf8",
  );
  await neon(url).query(baseline);
}
