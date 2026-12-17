-- One-time adoption of an existing db:push installation. The schema check,
-- sequence creation and migration marker commit or roll back together.
DO $baseline$
DECLARE
  signature text;
  next_number bigint;
BEGIN
  IF to_regclass('public.inbound_samples') IS NULL THEN
    RETURN;
  END IF;

  IF to_regclass('drizzle.__drizzle_migrations') IS NOT NULL THEN
    IF EXISTS (SELECT FROM drizzle.__drizzle_migrations) THEN
      RETURN;
    END IF;
  END IF;

  -- Fingerprint the public schema produced by replaying 0000 through 0012.
  -- Exclude sequence counters and table data. The migration test pins this
  -- fingerprint to a real replay, including all defaults, keys and indexes.
  WITH layout AS (
    SELECT c.relname AS tbl, 'col ' || a.attname AS key,
           concat_ws('|', format_type(a.atttypid, a.atttypmod), a.attnotnull::text,
                     pg_get_expr(d.adbin, d.adrelid)) AS definition
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
      AND a.attnum > 0 AND NOT a.attisdropped
    UNION ALL
    SELECT c.relname, 'constraint ' || k.conname, pg_get_constraintdef(k.oid)
    FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid
    WHERE k.connamespace = 'public'::regnamespace AND k.contype IN ('p','f','c','u')
    UNION ALL
    SELECT tablename, 'index ' || indexname, indexdef
    FROM pg_indexes WHERE schemaname = 'public'
  )
  SELECT encode(sha256(convert_to(string_agg(
    json_build_array(tbl, key, definition)::text, E'\n' ORDER BY tbl COLLATE "C", key COLLATE "C"
  ), 'UTF8')), 'hex') INTO signature FROM layout;

  IF signature IS DISTINCT FROM '3d78700a63dd8b2c8f9f2db434cd3545c8df0b61f6c8a84e402cd2ad95ab515c' THEN
    RAISE EXCEPTION 'Untracked database differs from migration 0012. No baseline was recorded.';
  END IF;

  CREATE SCHEMA IF NOT EXISTS drizzle;
  CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
    id serial PRIMARY KEY, hash text NOT NULL, created_at bigint
  );
  LOCK TABLE drizzle.__drizzle_migrations IN EXCLUSIVE MODE;
  IF EXISTS (SELECT FROM drizzle.__drizzle_migrations) THEN
    RETURN;
  END IF;

  -- 0010 also created a sequence outside the Drizzle table definitions.
  IF to_regclass('public.sample_request_seq') IS NULL THEN
    LOCK TABLE public.sample_requests IN SHARE ROW EXCLUSIVE MODE;
    SELECT greatest(10001, max(substring(request_number FROM 5)::bigint) + 1)
    INTO next_number FROM public.sample_requests WHERE request_number ~ '^SMP-[0-9]+$';
    EXECUTE format('CREATE SEQUENCE public.sample_request_seq START WITH %s', next_number);
  END IF;

  -- Drizzle uses the latest timestamp as the migration boundary.
  INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
  VALUES ('ceb76b0ce82f425c35158dcd6f43f8030f43e796399ae064e3bfcd240878eb9b', 1790270022873);
END
$baseline$;
