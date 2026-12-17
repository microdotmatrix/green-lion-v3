import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { createRequire } from "node:module";
import { test } from "node:test";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

const { PGlite } = createRequire(import.meta.resolve("drizzle-orm"))(
  "@electric-sql/pglite",
);
const config = { migrationsFolder: "drizzle" };
const migrations = readMigrationFiles(config);
const baseline = await readFile("scripts/baseline-0012.sql", "utf8");
const journal = JSON.parse(
  await readFile("drizzle/meta/_journal.json", "utf8"),
).entries;

async function database(t) {
  const client = new PGlite();
  t.after(() => client.close());
  return client;
}

async function upgrade(client) {
  await client.exec(baseline);
  await migrate(drizzle(client), config);
}

async function through0012(client) {
  for (const migration of migrations.slice(0, 13)) {
    for (const sql of migration.sql) await client.exec(sql);
  }
}

async function history(client) {
  const { rows } = await client.query(
    "SELECT hash, created_at FROM drizzle.__drizzle_migrations ORDER BY created_at",
  );
  return rows.map((row) => [row.hash, Number(row.created_at)]);
}

test("migration numbering, timestamps and snapshot ancestry are consistent", async () => {
  const files = (await readdir("drizzle")).filter((name) =>
    name.endsWith(".sql"),
  );
  assert.deepEqual(
    files.sort(),
    journal.map((entry) => entry.tag + ".sql"),
  );
  let previous = "00000000-0000-0000-0000-000000000000";
  for (const [index, item] of journal.entries()) {
    const prefix = String(index).padStart(4, "0");
    assert.equal(item.idx, index);
    assert.ok(item.tag.startsWith(prefix + "_"));
    assert.ok(item.when > (journal[index - 1]?.when ?? 0));
    // 0002 was handwritten. The following snapshot records its schema.
    if (index === 2) continue;
    const snapshot = JSON.parse(
      await readFile(`drizzle/meta/${prefix}_snapshot.json`, "utf8"),
    );
    assert.equal(snapshot.prevId, previous, item.tag);
    previous = snapshot.id;
  }
});

test("fresh installation and a repeat run apply each migration once", async (t) => {
  const client = await database(t);
  await upgrade(client);
  await upgrade(client);
  assert.deepEqual(
    await history(client),
    migrations.map((m) => [m.hash, m.folderMillis]),
  );
  await client.query('SELECT approved FROM "user" LIMIT 0');
  await client.query("SELECT id FROM admin_invite LIMIT 0");
  await client.query("SELECT seo FROM products LIMIT 0");
  await client.query("SELECT path FROM static_page_seo LIMIT 0");
});

test("existing 0012 installation with empty history keeps data and advances request numbers", async (t) => {
  const client = await database(t);
  await through0012(client);
  await client.exec(`
    CREATE SCHEMA drizzle;
    CREATE TABLE drizzle.__drizzle_migrations(id serial PRIMARY KEY, hash text NOT NULL, created_at bigint);
    DROP SEQUENCE sample_request_seq;
    INSERT INTO "user" (id, name, email, approved) VALUES ('member','Member','member@example.org',false);
    INSERT INTO products (id, sku, name, description) VALUES ('widget','SKU','Widget','Original');
    INSERT INTO sample_requests (request_number,recipient_name,address_line1,city,state,postal_code)
    VALUES ('SMP-10123','Member','A','B','C','D');
  `);
  await upgrade(client);
  await upgrade(client);
  assert.deepEqual(
    await history(client),
    migrations.slice(12).map((m) => [m.hash, m.folderMillis]),
  );
  const { rows } = await client.query(`
    SELECT name,seo, nextval('sample_request_seq') AS next,
      (SELECT approved FROM "user" WHERE id='member') AS approved
    FROM products WHERE id='widget'`);
  assert.deepEqual(rows, [
    { name: "Widget", seo: null, next: 10124, approved: false },
  ]);
});

test("a mismatched schema is not marked as migrated and an existing sequence never resets", async (t) => {
  const client = await database(t);
  await through0012(client);
  await client.exec(
    "ALTER TABLE products ADD COLUMN unexpected text; ALTER SEQUENCE sample_request_seq RESTART WITH 14800",
  );
  await assert.rejects(client.exec(baseline), /differs from migration 0012/);
  const { rows } = await client.query(
    "SELECT to_regclass('drizzle.__drizzle_migrations') AS ledger",
  );
  assert.equal(rows[0].ledger, null);
  await client.exec("ALTER TABLE products DROP COLUMN unexpected");
  await upgrade(client);
  assert.equal(
    (await client.query("SELECT nextval('sample_request_seq') AS next")).rows[0]
      .next,
    14800,
  );
});

test("help and custom migration targets bypass the default database", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "gli-migration-"));
  const file = join(folder, "drizzle.config.cjs");
  const url = join(folder, "test-db");
  t.after(() => rm(folder, { recursive: true, force: true }));
  const options = {
    dialect: "postgresql",
    driver: "pglite",
    out: "./drizzle",
    dbCredentials: { url },
  };
  await writeFile(file, "module.exports = " + JSON.stringify(options));
  for (const args of [["--help"], ["--config", file]]) {
    const result = spawnSync(
      process.execPath,
      ["scripts/migrate.mjs", ...args],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: resolve("node_modules/.bin") + delimiter + process.env.PATH,
          DATABASE_URL: "invalid-default-url",
        },
      },
    );
    assert.equal(result.status, 0, result.stderr || result.stdout);
  }
  const client = new PGlite(url);
  try {
    assert.equal((await history(client)).length, migrations.length);
  } finally {
    await client.close();
  }
});
