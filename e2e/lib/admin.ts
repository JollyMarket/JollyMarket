import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Config } from "./env";
import type { ReadOnlyDb } from "./db";
import { JOLLY_PREFIX, RUN_EMAIL_RE, SYNTHETIC_EMAIL_RE, anonIdsOf, assertRunId, jollyName } from "./ids";

/**
 * Service-role cleanup. The secret key is used for exactly three things: removing evidence objects
 * through the Storage API, `purge_synthetic_jolly`, and `purge_synthetic_users`. Both RPCs refuse
 * anything that isn't synthetic (`[E2E] …` Jollies, `e2e+…@jollymarket.fyi` users); this module
 * re-checks those patterns before calling them. Discovery uses read-only SQL.
 */

export function adminClient(cfg: Config): SupabaseClient {
  return createClient(cfg.supabaseUrl, cfg.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export interface RunArtifacts {
  runId: string;
  jollyIds: string[];
  userIds: string[];
  anonIds: string[];
}

export interface CleanupResult extends RunArtifacts {
  evidenceRemoved: string[];
  jolliesPurged: { id: string; result: unknown }[];
  usersPurged: number;
  errors: string[];
}

/** Everything a run left behind, found by its run id (plus ids the caller already knows). */
export async function discoverRun(db: ReadOnlyDb, runId: string, known: Partial<RunArtifacts> = {}): Promise<RunArtifacts> {
  assertRunId(runId);
  const jollies = await db.rows<{ id: string }>("select id from public.jollies where name = $1", [jollyName(runId)]);
  const users = await db.rows<{ id: string; email: string }>("select id, email from auth.users where email like $1", [`e2e+${runId}-%@jollymarket.fyi`]);
  const runUsers = users.filter((u) => RUN_EMAIL_RE.exec(u.email)?.[1] === runId);
  return {
    runId,
    jollyIds: [...new Set([...(known.jollyIds ?? []), ...jollies.map((j) => j.id)])],
    userIds: [...new Set([...(known.userIds ?? []), ...runUsers.map((u) => u.id)])],
    anonIds: [...new Set([...(known.anonIds ?? []), ...anonIdsOf(runId)])],
  };
}

export async function cleanupRun(cfg: Config, db: ReadOnlyDb, runId: string, known: Partial<RunArtifacts> = {}): Promise<CleanupResult> {
  const found = await discoverRun(db, runId, known);
  const admin = adminClient(cfg);
  const res: CleanupResult = { ...found, evidenceRemoved: [], jolliesPurged: [], usersPurged: 0, errors: [] };

  for (const jollyId of found.jollyIds) {
    const row = await db.rows<{ name: string }>("select name from public.jollies where id = $1", [jollyId]);
    if (row.length && !row[0].name.startsWith(JOLLY_PREFIX)) {
      res.errors.push(`refusing to touch non-synthetic jolly ${jollyId}`);
      continue;
    }
    // Storage first: direct SQL deletes on storage.objects are blocked, and the purge can't reach them.
    const objects = await db.rows<{ name: string }>("select name from storage.objects where bucket_id = 'evidence' and name like $1", [`${jollyId}/%`]);
    if (objects.length) {
      const { data, error } = await admin.storage.from("evidence").remove(objects.map((o) => o.name));
      if (error) res.errors.push(`storage remove ${jollyId}: ${error.message}`);
      res.evidenceRemoved.push(...(data ?? []).map((o) => o.name));
    }
    if (row.length) {
      const { data, error } = await admin.rpc("purge_synthetic_jolly", { p_jolly: jollyId });
      if (error) res.errors.push(`purge_synthetic_jolly ${jollyId}: ${error.message}`);
      else res.jolliesPurged.push({ id: jollyId, result: data });
    }
  }

  const users = found.userIds.length
    ? await db.rows<{ id: string; email: string | null }>("select id, email from auth.users where id = any($1::uuid[])", [found.userIds])
    : [];
  const bad = users.filter((u) => !SYNTHETIC_EMAIL_RE.test(u.email ?? ""));
  if (bad.length) {
    res.errors.push(`refusing to purge ${bad.length} non-synthetic user(s)`);
  } else {
    // Called even with no users left so the pinned anon ids' signed-out events are removed too.
    const { data, error } = await admin.rpc("purge_synthetic_users", { p_users: users.map((u) => u.id), p_anon_ids: found.anonIds });
    if (error) res.errors.push(`purge_synthetic_users: ${error.message}`);
    else res.usersPurged = Number(data ?? 0);
  }
  return res;
}

export interface AuditRow {
  table: string;
  count: number;
}

/** Read-only proof that nothing from the run remains. */
export async function auditRun(db: ReadOnlyDb, a: RunArtifacts): Promise<AuditRow[]> {
  const j = a.jollyIds;
  const u = a.userIds;
  const name = jollyName(a.runId);
  const emailLike = `e2e+${a.runId}-%@jollymarket.fyi`;
  const queries: [string, string, unknown[]][] = [
    ["jollies", "select count(*)::int as n from public.jollies where id = any($1::uuid[]) or name = $2", [j, name]],
    ["accounts", "select count(*)::int as n from public.accounts where jolly_id = any($1::uuid[]) or owner_user_id = any($2::uuid[])", [j, u]],
    ["memberships", "select count(*)::int as n from public.memberships where jolly_id = any($1::uuid[]) or user_id = any($2::uuid[])", [j, u]],
    ["markets", "select count(*)::int as n from public.markets where jolly_id = any($1::uuid[]) or creator_id = any($2::uuid[])", [j, u]],
    ["outcomes", "select count(*)::int as n from public.outcomes where jolly_id = any($1::uuid[])", [j]],
    ["trades", "select count(*)::int as n from public.trades where jolly_id = any($1::uuid[]) or user_id = any($2::uuid[])", [j, u]],
    ["positions", "select count(*)::int as n from public.positions where jolly_id = any($1::uuid[]) or user_id = any($2::uuid[])", [j, u]],
    ["ledger_entries", "select count(*)::int as n from public.ledger_entries where jolly_id = any($1::uuid[])", [j]],
    ["invites", "select count(*)::int as n from public.invites where jolly_id = any($1::uuid[]) or created_by = any($2::uuid[])", [j, u]],
    ["resolutions", "select count(*)::int as n from public.resolutions where jolly_id = any($1::uuid[]) or resolved_by = any($2::uuid[])", [j, u]],
    ["resolution_evidence", "select count(*)::int as n from public.resolution_evidence where jolly_id = any($1::uuid[]) or uploaded_by = any($2::uuid[])", [j, u]],
    ["market_maker_grants", "select count(*)::int as n from public.market_maker_grants where jolly_id = any($1::uuid[]) or user_id = any($2::uuid[]) or granted_by = any($2::uuid[])", [j, u]],
    ["profiles", "select count(*)::int as n from public.profiles where id = any($1::uuid[]) or username like $2 or display_name like $3", [u, `e2e\\_${a.runId.slice(-4)}\\_%`, `E2E ${a.runId.slice(-4)} %`]],
    ["auth.users", "select count(*)::int as n from auth.users where id = any($1::uuid[]) or email like $2", [u, emailLike]],
    ["analytics_events", "select count(*)::int as n from public.analytics_events where user_id = any($1::uuid[]) or anon_id = any($2::text[])", [u, a.anonIds]],
    [
      "storage.objects (evidence)",
      "select count(*)::int as n from storage.objects where bucket_id = 'evidence' and split_part(name, '/', 1) = any($1::text[])",
      [j],
    ],
  ];
  const out: AuditRow[] = [];
  for (const [table, sql, params] of queries) {
    out.push({ table, count: (await db.one<{ n: number }>(sql, params)).n });
  }
  return out;
}

/** Run ids with synthetic leftovers older than `hours` (Jollies by name, users by email). */
export async function leftoverRunIds(db: ReadOnlyDb, hours: number): Promise<{ runIds: string[]; strays: { jollyIds: string[]; userIds: string[] } }> {
  const jollies = await db.rows<{ id: string; name: string }>(
    "select id, name from public.jollies where name like '[E2E] %' and created_at < now() - make_interval(hours => $1)",
    [hours],
  );
  const users = await db.rows<{ id: string; email: string }>(
    "select id, email from auth.users where email like 'e2e+%@jollymarket.fyi' and created_at < now() - make_interval(hours => $1)",
    [hours],
  );
  const runIds = new Set<string>();
  const strays = { jollyIds: [] as string[], userIds: [] as string[] };
  for (const jl of jollies) {
    const id = jl.name.slice(JOLLY_PREFIX.length);
    if (/^\d{8}-\d{6}-[a-z0-9]{4}$/.test(id)) runIds.add(id);
    else strays.jollyIds.push(jl.id);
  }
  for (const us of users) {
    const m = RUN_EMAIL_RE.exec(us.email);
    if (m) runIds.add(m[1]);
    else if (SYNTHETIC_EMAIL_RE.test(us.email)) strays.userIds.push(us.id);
  }
  return { runIds: [...runIds].sort(), strays };
}

/** Purges synthetic leftovers that don't follow this suite's run-id format (still pattern-guarded server-side). */
export async function purgeStrays(cfg: Config, db: ReadOnlyDb, strays: { jollyIds: string[]; userIds: string[] }): Promise<string[]> {
  const admin = adminClient(cfg);
  const errors: string[] = [];
  for (const id of strays.jollyIds) {
    const objects = await db.rows<{ name: string }>("select name from storage.objects where bucket_id = 'evidence' and name like $1", [`${id}/%`]);
    if (objects.length) {
      const { error } = await admin.storage.from("evidence").remove(objects.map((o) => o.name));
      if (error) errors.push(`storage remove ${id}: ${error.message}`);
    }
    const { error } = await admin.rpc("purge_synthetic_jolly", { p_jolly: id });
    if (error) errors.push(`purge_synthetic_jolly ${id}: ${error.message}`);
  }
  if (strays.userIds.length) {
    const { error } = await admin.rpc("purge_synthetic_users", { p_users: strays.userIds, p_anon_ids: [] });
    if (error) errors.push(`purge_synthetic_users: ${error.message}`);
  }
  return errors;
}
