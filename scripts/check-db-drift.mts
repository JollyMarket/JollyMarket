// Compares the production database with what supabase/migrations builds on a fresh Postgres, so
// schema changes made outside migrations (dashboard edits, manual SQL) and migrations that never ran
// are caught. Read-only against production.
//
//   DATABASE_URL=<disposable Postgres> PROD_DATABASE_URL=<production> npm run check:drift
//   (locally: mise exec postgres@17 -- scripts/with-test-db.sh npm run check:drift)
//
// Compared, for objects the migrations own (schemas public and storage policies): applied migration
// versions, functions (body, signature defaults, language, volatility, SECURITY DEFINER, settings,
// EXECUTE for API roles), tables (RLS, table and column grants to API roles), RLS policies, triggers
// and the realtime publication.
import pg from "pg";
import { buildReferenceDb, migrationFiles } from "../supabase/tests/reference-db.ts";

const API_ROLES = ["anon", "authenticated", "service_role"];
/** Created by Supabase itself (dashboard "auto-enable RLS" event trigger), not by our migrations. */
const IGNORED: Record<string, true> = { "function public.rls_auto_enable()": true };

type Snapshot = Map<string, string>;

const QUERIES: Record<string, string> = {
  function: `
    select format('%s.%s(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) as key,
           json_build_object(
             'returns', pg_get_function_result(p.oid),
             'language', (select l.lanname from pg_language l where l.oid = p.prolang),
             'volatility', p.provolatile,
             'defaults', pg_get_expr(p.proargdefaults, 0),
             'security_definer', p.prosecdef,
             'settings', p.proconfig,
             'body_md5', md5(p.prosrc),
             'execute', (select json_object_agg(r, has_function_privilege(r, p.oid, 'EXECUTE')) from unnest($1::text[]) r)
           )::text as value
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`,
  table: `
    select format('%s.%s', n.nspname, c.relname) as key,
           json_build_object(
             'kind', c.relkind,
             'rls', c.relrowsecurity,
             'force_rls', c.relforcerowsecurity,
             'grants', (select json_object_agg(r, (
               select coalesce(json_agg(priv order by priv), '[]'::json)
               from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) priv
               where has_table_privilege(r, c.oid, priv)
             )) from unnest($1::text[]) r),
             -- Column-level grants (e.g. UPDATE on two profiles columns) don't show in has_table_privilege.
             'column_grants', (select json_object_agg(r, (
               select coalesce(json_object_agg(priv, cols), '{}'::json) from (
                 select priv, json_agg(a.attname order by a.attnum) as cols
                 from unnest(array['SELECT','INSERT','UPDATE','REFERENCES']) priv
                 join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
                 where has_column_privilege(r, c.oid, a.attnum, priv) and not has_table_privilege(r, c.oid, priv)
                 group by priv
               ) per_priv
             )) from unnest($1::text[]) r)
           )::text as value
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')`,
  policy: `
    select format('%s.%s: %s', schemaname, tablename, policyname) as key,
           json_build_object('cmd', cmd, 'permissive', permissive, 'roles', (select array_agg(r order by r) from unnest(roles) r),
                             'using', qual, 'check', with_check)::text as value
    from pg_policies where schemaname in ('public', 'storage')`,
  trigger: `
    select format('%s.%s: %s', n.nspname, c.relname, t.tgname) as key,
           json_build_object('function', t.tgfoid::regproc::text, 'enabled', t.tgenabled, 'def', pg_get_triggerdef(t.oid))::text as value
    from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and not t.tgisinternal`,
  realtime: `
    select format('%s.%s', schemaname, tablename) as key, 'published' as value
    from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'`,
};

async function snapshot(url: string, readOnly: boolean): Promise<Snapshot> {
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    if (readOnly) await db.query("set default_transaction_read_only = on");
    const snap: Snapshot = new Map();
    for (const [kind, sql] of Object.entries(QUERIES)) {
      const { rows } = await db.query<{ key: string; value: string }>(sql, sql.includes("$1") ? [API_ROLES] : []);
      for (const r of rows) if (!IGNORED[`${kind} ${r.key}`]) snap.set(`${kind} ${r.key}`, r.value);
    }
    return snap;
  } finally {
    await db.end();
  }
}

async function appliedVersions(url: string): Promise<string[]> {
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("set default_transaction_read_only = on");
    const { rows } = await db.query<{ version: string }>("select version from supabase_migrations.schema_migrations order by version");
    return rows.map((r) => r.version);
  } finally {
    await db.end();
  }
}

async function main() {
  const adminUrl = process.env.DATABASE_URL;
  const prodUrl = process.env.PROD_DATABASE_URL;
  if (!adminUrl || !prodUrl) throw new Error("DATABASE_URL (disposable Postgres) and PROD_DATABASE_URL are required");

  const problems: string[] = [];

  const local = new Set(migrationFiles().map((f) => f.split("_")[0]));
  const remote = new Set(await appliedVersions(prodUrl));
  for (const v of local) if (!remote.has(v)) problems.push(`migration ${v} is in the repo but not applied to production`);
  for (const v of remote) if (!local.has(v)) problems.push(`migration ${v} is applied to production but missing from the repo`);

  const refUrl = await buildReferenceDb(adminUrl, "jollymarket_drift_reference");
  const [expected, actual] = await Promise.all([snapshot(refUrl, false), snapshot(prodUrl, true)]);
  for (const [key, want] of expected) {
    const got = actual.get(key);
    if (got === undefined) problems.push(`${key}: missing in production`);
    else if (got !== want) problems.push(`${key}: differs\n    migrations: ${want}\n    production: ${got}`);
  }
  for (const key of actual.keys()) if (!expected.has(key)) problems.push(`${key}: in production but not created by any migration`);

  if (problems.length) {
    console.error(`Production has drifted from supabase/migrations (${problems.length}):\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`No drift: ${local.size} migrations applied; ${expected.size} objects match.`);
}

await main();
