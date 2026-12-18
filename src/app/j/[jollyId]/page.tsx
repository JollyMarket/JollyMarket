import type { Metadata } from "next";
import { Board } from "@/components/board/board";
import type { Member } from "@/lib/board";
import { loadJollyShell } from "@/lib/jolly-shell";
import { rankMovement, standingsAt } from "@/lib/standings";
import { loadCurrentStandings, loadStandingsHistory } from "@/lib/standings-data";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/j/[jollyId]">): Promise<Metadata> {
  const { jollyId } = await params;
  const shell = await loadJollyShell(jollyId);
  return { title: shell.jolly.name };
}

export default async function JollyBoardPage({ params }: PageProps<"/j/[jollyId]">) {
  const { jollyId } = await params;
  const shell = await loadJollyShell(jollyId);
  const supabase = await createClient();

  const [standingsNow, history] = await Promise.all([loadCurrentStandings(jollyId), loadStandingsHistory(jollyId)]);
  const renderedAt = new Date();
  const movement24h = rankMovement(standingsNow, standingsAt(history, new Date(renderedAt.getTime() - 86_400_000)));

  const [markets, outcomes, trades, positions, members, resolutions] = await Promise.all([
    supabase
      .from("markets")
      .select("id, title, description, status, b, close_time, created_at, creator_id, version, resolved_at, cancelled_at, cancel_reason")
      .eq("jolly_id", jollyId)
      .order("created_at", { ascending: false }),
    supabase.from("outcomes").select("id, market_id, label, position, q, initial_q").eq("jolly_id", jollyId),
    // Toy scale (≤ 20 members): the whole recent tape drives volume, charts and activity client-side.
    supabase
      .from("trades")
      .select("id, market_id, outcome_id, user_id, side, qty, cost, created_at")
      .eq("jolly_id", jollyId)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("positions").select("user_id, outcome_id, market_id, shares, avg_cost").eq("jolly_id", jollyId).gt("shares", 0),
    supabase
      .from("memberships")
      .select("user_id, role, account_id, accounts(balance), profiles(username, display_name)")
      .eq("jolly_id", jollyId),
    supabase.from("resolutions").select("market_id, winning_outcome_id, writeup_md, resolved_by, resolved_at").eq("jolly_id", jollyId),
  ]);

  const memberRows: Member[] = (members.data ?? []).map((m) => ({
    userId: m.user_id,
    username: m.profiles?.username ?? "unknown",
    displayName: m.profiles?.display_name ?? null,
    role: m.role,
    accountId: m.account_id,
    balance: m.accounts?.balance ?? 0,
  }));

  return (
    <Board
      jollyId={jollyId}
      jollyName={shell.jolly.name}
      jollyDescription={shell.jolly.description}
      me={{ userId: shell.userId, role: shell.role, isMarketMaker: shell.isMarketMaker }}
      creatorId={shell.jolly.creatorId}
      serverNow={renderedAt.toISOString()}
      startingBalance={history.startingBalance}
      movement24h={movement24h}
      initial={{
        markets: markets.data ?? [],
        outcomes: outcomes.data ?? [],
        trades: trades.data ?? [],
        positions: positions.data ?? [],
        members: memberRows,
        resolutions: resolutions.data ?? [],
      }}
    />
  );
}
