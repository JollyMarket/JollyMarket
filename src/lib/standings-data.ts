import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  currentStandings,
  type HistoryInput,
  type Standing,
  type StandingsMember,
  type StandingsResolution,
  type StandingsTrade,
} from "./standings";

/** PostgREST caps responses (1000 rows by default); page through with stable ordering. */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < size) return out;
  }
}

/** Current-standings inputs for one Jolly (RLS: members only). Cached per request. */
export const loadStandingsInput = cache(async (jollyId: string) => {
  const supabase = await createClient();
  const [jolly, members, markets, outcomes, positions] = await Promise.all([
    supabase.from("jollies").select("starting_balance, created_at").eq("id", jollyId).maybeSingle(),
    supabase
      .from("memberships")
      .select("user_id, account_id, accounts(balance), profiles(username, display_name)")
      .eq("jolly_id", jollyId),
    supabase.from("markets").select("id, b, status, resolved_at, cancelled_at").eq("jolly_id", jollyId),
    supabase.from("outcomes").select("id, market_id, position, q, initial_q").eq("jolly_id", jollyId),
    supabase.from("positions").select("user_id, outcome_id, market_id, shares").eq("jolly_id", jollyId).gt("shares", 0),
  ]);
  const memberRows: StandingsMember[] = (members.data ?? []).map((m) => ({
    userId: m.user_id,
    username: m.profiles?.username ?? "unknown",
    displayName: m.profiles?.display_name ?? null,
    accountId: m.account_id,
    balance: m.accounts?.balance ?? 0,
  }));
  return {
    startingBalance: jolly.data?.starting_balance ?? 100,
    createdAt: jolly.data?.created_at ?? new Date().toISOString(),
    members: memberRows,
    markets: markets.data ?? [],
    outcomes: outcomes.data ?? [],
    positions: positions.data ?? [],
  };
});

export const loadCurrentStandings = cache(async (jollyId: string): Promise<Standing[]> => currentStandings(await loadStandingsInput(jollyId)));

/** Full history inputs (trade tape + members' ledger) for replays: movement, sparklines, calls. */
export const loadStandingsHistory = cache(async (jollyId: string): Promise<HistoryInput & { resolutions: StandingsResolution[]; createdAt: string }> => {
  const supabase = await createClient();
  const input = await loadStandingsInput(jollyId);
  const accountIds = input.members.map((m) => m.accountId);
  const [trades, ledger, resolutions] = await Promise.all([
    fetchAll<StandingsTrade>((from, to) =>
      supabase
        .from("trades")
        .select("market_id, outcome_id, user_id, side, qty, created_at")
        .eq("jolly_id", jollyId)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    fetchAll<{ account_id: string; amount: number; created_at: string }>((from, to) =>
      supabase
        .from("ledger_entries")
        .select("account_id, amount, created_at")
        .eq("jolly_id", jollyId)
        .in("account_id", accountIds)
        .order("id")
        .range(from, to),
    ),
    supabase.from("resolutions").select("market_id, winning_outcome_id, resolved_at").eq("jolly_id", jollyId),
  ]);
  return {
    startingBalance: input.startingBalance,
    createdAt: input.createdAt,
    members: input.members,
    markets: input.markets,
    outcomes: input.outcomes,
    trades,
    ledger,
    resolutions: resolutions.data ?? [],
  };
});
