import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";

const args = process.argv.slice(2);

// Only the default command uses .env.local. Never touch that database when
// printing help or when the caller selects a different configuration.
if (args.length === 0) {
  dotenv.config({ path: ".env.local", quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");

  if (new URL(url).hostname.endsWith(".neon.tech")) {
    const baseline = await readFile(
      new URL("baseline-0012.sql", import.meta.url),
      "utf8",
    );
    await neon(url).query(baseline);
  }
}

const result = spawnSync("drizzle-kit", ["migrate", ...args], {
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
