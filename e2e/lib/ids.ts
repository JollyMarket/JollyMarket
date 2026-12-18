import { createHash, randomBytes } from "node:crypto";

/**
 * Synthetic identities. Everything the suite creates is derivable from the run id, so a crashed run
 * can be cleaned up later from the id alone (`--cleanup <runId>`) or found by pattern (`--sweep`).
 */

export const PERSONAS = ["owner", "alice", "bob", "carol", "outsider"] as const;
export type Persona = (typeof PERSONAS)[number];

/** `20261218-153012-k3x9`: UTC timestamp + 4 random base-36 chars (lowercase, digits, hyphens). */
export const RUN_ID_RE = /^\d{8}-\d{6}-[a-z0-9]{4}$/;

export const JOLLY_PREFIX = "[E2E] ";
/** Same pattern purge_synthetic_users enforces server-side. */
export const SYNTHETIC_EMAIL_RE = /^e2e\+[a-z0-9-]+@jollymarket\.fyi$/;
/** Our emails: e2e+<runId>-<persona>@jollymarket.fyi. */
export const RUN_EMAIL_RE = /^e2e\+(\d{8}-\d{6}-[a-z0-9]{4})-([a-z0-9]+)@jollymarket\.fyi$/;

export function newRunId(now = new Date()): string {
  const iso = now.toISOString();
  const rand = [...randomBytes(4)].map((b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
  return `${iso.slice(0, 10).replace(/-/g, "")}-${iso.slice(11, 19).replace(/:/g, "")}-${rand}`;
}

export function assertRunId(runId: string): string {
  if (!RUN_ID_RE.test(runId)) throw new Error(`not a synthetic run id: ${JSON.stringify(runId)} (expected ${RUN_ID_RE})`);
  return runId;
}

export const jollyName = (runId: string) => `${JOLLY_PREFIX}${runId}`;
export const emailOf = (runId: string, p: Persona) => `e2e+${runId}-${p}@jollymarket.fyi`;
/** Human-facing synthetic display names; internal usernames are generated from email addresses. */
export const displayNameOf = (runId: string, p: Persona) => `E2E ${runId.slice(-4)} ${p}`;

/** Deterministic per-run, per-persona browser anon id (pinned into localStorage.jm_anon_id). */
export function anonIdOf(runId: string, p: Persona): string {
  const h = createHash("sha256").update(`jm-e2e:${runId}:${p}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const anonIdsOf = (runId: string) => PERSONAS.map((p) => anonIdOf(runId, p));

export function randomPassword(): string {
  return randomBytes(18).toString("base64url");
}
