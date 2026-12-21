/**
 * Product analytics event catalog (docs/analytics.md). The SQL allow-list in
 * supabase/migrations/*_analytics.sql must match these names (asserted by supabase/tests/analytics.test.ts).
 * Props never carry PII or user content: no emails, names, titles or free text.
 */
export interface EventProps {
  landing_cta_clicked: { cta: "nav_signin" | "nav_signup" | "hero_create" | "hero_invite" };
  signup_completed: { via_invite: boolean };
  signup_failed: { via_invite: boolean };
  login_completed: { method: "password" };
  login_failed: { method: "password" };
  magic_link_requested: Record<string, never>;
  password_reset_requested: Record<string, never>;
  jolly_created: Record<string, never>;
  invite_link_created: { expires: "never" | "24h" | "7d"; max_uses: number | null };
  invite_link_copied: Record<string, never>;
  invite_viewed: { state: "valid" | "invalid" | "member" | "not_found"; signed_in: boolean };
  invite_accepted: Record<string, never>;
  market_viewed: { market_type: "binary" | "multi"; status: "open" | "resolved" | "cancelled" };
  trade_completed: { side: "buy" | "sell"; market_type: "binary" | "multi"; tokens_bucket: string };
  trade_failed: { side: "buy" | "sell"; code: string };
  market_created: { market_type: "binary" | "multi"; outcomes: number; has_close_time: boolean; opening_price_set: boolean };
  evidence_uploaded: { kind: "image" | "pdf" | "text" | "other"; size_kb: number };
  market_resolved: { evidence_count: number; has_writeup: boolean };
  market_cancelled: { has_reason: boolean };
  market_maker_granted: { duration: "permanent" | "1d" | "7d" | "30d"; can_resolve: boolean };
  standings_viewed: { period: "24h" | "7d"; members: number };
  rank_toast_shown: { direction: "up" | "down" };
}

export type EventName = keyof EventProps;

export const EVENT_NAMES = [
  "landing_cta_clicked",
  "signup_completed",
  "signup_failed",
  "login_completed",
  "login_failed",
  "magic_link_requested",
  "password_reset_requested",
  "jolly_created",
  "invite_link_created",
  "invite_link_copied",
  "invite_viewed",
  "invite_accepted",
  "market_viewed",
  "trade_completed",
  "trade_failed",
  "market_created",
  "evidence_uploaded",
  "market_resolved",
  "market_cancelled",
  "market_maker_granted",
  "standings_viewed",
  "rank_toast_shown",
] as const satisfies readonly EventName[];

/** Coarse spend buckets so trade sizes are analyzable without exact amounts. */
export function tokensBucket(tokens: number): string {
  if (tokens < 1) return "<1";
  if (tokens < 5) return "1-5";
  if (tokens < 10) return "5-10";
  if (tokens < 25) return "10-25";
  if (tokens < 50) return "25-50";
  return "50+";
}
