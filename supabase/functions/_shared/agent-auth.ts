/**
 * Agent-key helpers for the `mcp` Edge Function (PLAN.md ADR-022). Keys are `jm_` + 64 hex,
 * minted by create_agent_key; the database stores only their SHA-256, so the function hashes the
 * bearer before every agent_* RPC.
 *
 * No runtime dependencies besides evidence.ts. Coverage is held at 100% (docs/testing.md).
 */
import { sha256Hex } from "./evidence.ts";

export const AGENT_KEY_RE = /^jm_[0-9a-f]{64}$/;

/** The agent key from an `Authorization: Bearer jm_…` header, or null when absent or malformed. */
export function bearerAgentKey(header: string | null): string | null {
  const token = /^bearer\s+(.+)$/i.exec(header ?? "")?.[1].trim();
  return token && AGENT_KEY_RE.test(token) ? token : null;
}

/** agent_keys.key_hash for a key. */
export function hashAgentKey(key: string): Promise<string> {
  return sha256Hex(new TextEncoder().encode(key));
}

/** Caller-safe text for an RPC error: JMxxx errors are ours and user-facing; anything else is hidden. */
export function describeRpcError(err: { code?: string; message?: string } | null): string {
  return err?.code && /^JM\d{3}$/.test(err.code) ? `${err.code}: ${err.message}` : "JM500: internal error";
}
