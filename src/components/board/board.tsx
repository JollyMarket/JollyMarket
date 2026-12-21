"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { buttonClass } from "@/components/ui";
import {
  boardReducer,
  boardStandings,
  initBoard,
  isTradable,
  marketVolume,
  type BoardEvent,
  type BoardState,
  type Market,
  type Outcome,
  type Position,
  type Resolution,
  type Trade,
} from "@/lib/board";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";
import { useNow } from "@/lib/use-now";
import { Leaderboard } from "./leaderboard";
import { MarketModal } from "./market-modal";
import { MarketTile } from "./market-tile";

export interface BoardProps {
  jollyId: string;
  jollyName: string;
  jollyDescription: string | null;
  creatorId: string;
  me: { userId: string; role: "owner" | "member"; isMarketMaker: boolean; canResolveOwn: boolean };
  /** Render-time clock from the server so relative times hydrate identically; ticks client-side after mount. */
  serverNow: string;
  startingBalance: number;
  /** Each member's rank 24 hours ago (server replay); movement is computed against live ranks. */
  prevRanks24h: Record<string, number>;
  initial: Parameters<typeof initBoard>[0];
}

type Filter = "open" | "resolved" | "all";
type Sort = "newest" | "volume" | "closing";

export function Board({ jollyId, jollyName, jollyDescription, creatorId, me, serverNow, startingBalance, prevRanks24h, initial }: BoardProps) {
  const [state, dispatch] = useReducer(boardReducer, initial, initBoard);
  const searchParams = useSearchParams();
  const openMarketId = searchParams.get("m");
  const initialOutcome = searchParams.get("o");
  const [filter, setFilter] = useState<Filter>("open");
  const [sort, setSort] = useState<Sort>("newest");
  const [query, setQuery] = useState("");
  const [live, setLive] = useState(false);
  const now = useNow(serverNow);
  const standings = useMemo(() => boardStandings(state, startingBalance), [state, startingBalance]);
  const myRank = standings.find((s) => s.userId === me.userId)?.rank;

  // Rank toast: only for a rank change caused by the user's own successful trade. Armed at submit,
  // judged once the trade's Realtime burst has settled, and skipped if anyone else traded meanwhile.
  const latest = useRef({ rank: myRank, of: standings.length });
  useEffect(() => {
    latest.current = { rank: myRank, of: standings.length };
  });
  const tradeWatch = useRef<{ before: number; foreign: boolean } | null>(null);
  const [rankToast, setRankToast] = useState<{ text: string; up: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const reloadMembers = useCallback(async () => {
    const { data } = await createClient()
      .from("memberships")
      .select("user_id, role, account_id, accounts(balance), profiles(username, display_name)")
      .eq("jolly_id", jollyId);
    if (!data) return;
    dispatch({
      table: "members",
      rows: data.map((m) => ({
        userId: m.user_id,
        username: m.profiles?.username ?? "unknown",
        displayName: m.profiles?.display_name ?? null,
        role: m.role,
        accountId: m.account_id,
        balance: m.accounts?.balance ?? 0,
      })),
    });
  }, [jollyId]);

  // Realtime: one channel per Jolly; RLS on the server filters to rows this member may see.
  useEffect(() => {
    const supabase = createClient();
    const filterBy = `jolly_id=eq.${jollyId}`;
    const on = <T,>(table: string, event: "INSERT" | "UPDATE" | "*", map: (row: T) => BoardEvent | null) => ({
      table,
      event,
      map,
    });
    const handlers = [
      on<Market>("markets", "*", (row) => ({ table: "markets", row })),
      on<Outcome>("outcomes", "*", (row) => ({ table: "outcomes", row })),
      on<Trade>("trades", "INSERT", (row) => {
        if (tradeWatch.current && row.user_id !== me.userId) tradeWatch.current.foreign = true;
        return { table: "trades", row };
      }),
      on<Position>("positions", "*", (row) => ({ table: "positions", row })),
      on<{ id: string; balance: number }>("accounts", "UPDATE", (row) => ({ table: "accounts", row })),
      on<Resolution>("resolutions", "INSERT", (row) => ({ table: "resolutions", row })),
    ];
    let channel = supabase.channel(`jolly:${jollyId}`);
    for (const h of handlers) {
      channel = channel.on(
        "postgres_changes",
        { event: h.event, schema: "public", table: h.table, filter: filterBy },
        (payload) => {
          const ev = h.map(payload.new as never);
          if (ev) dispatch(ev);
        },
      );
    }
    channel = channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "memberships", filter: filterBy }, () => {
      void reloadMembers();
    });
    channel.subscribe((status) => setLive(status === "SUBSCRIBED"));
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [jollyId, me.userId, reloadMembers]);

  /** Belt and braces after our own trade: refetch the market's rows in case Realtime lags. */
  const refreshMarket = useCallback(
    async (marketId: string) => {
      const supabase = createClient();
      const [m, o, p, a] = await Promise.all([
        supabase
          .from("markets")
          .select("id, title, description, status, b, close_time, created_at, creator_id, version, resolved_at, cancelled_at, cancel_reason")
          .eq("id", marketId)
          .single(),
        supabase.from("outcomes").select("id, market_id, label, position, q, initial_q").eq("market_id", marketId),
        supabase.from("positions").select("user_id, outcome_id, market_id, shares, avg_cost").eq("market_id", marketId).eq("user_id", me.userId),
        supabase.from("accounts").select("id, balance").eq("id", state.members[me.userId]?.accountId ?? "").maybeSingle(),
      ]);
      if (m.data) dispatch({ table: "markets", row: m.data });
      for (const row of o.data ?? []) dispatch({ table: "outcomes", row });
      for (const row of p.data ?? []) dispatch({ table: "positions", row });
      if (a.data) dispatch({ table: "accounts", row: a.data });
      const t = await supabase
        .from("trades")
        .select("id, market_id, outcome_id, user_id, side, qty, cost, created_at")
        .eq("market_id", marketId)
        .order("created_at", { ascending: false })
        .limit(20);
      for (const row of t.data ?? []) dispatch({ table: "trades", row });
    },
    [me.userId, state.members],
  );

  const visible = useMemo(() => selectMarkets(state, filter, sort, query, now), [state, filter, sort, query, now]);
  const openMarket = openMarketId ? state.markets[openMarketId] : undefined;
  const counts = useMemo(() => {
    const all = Object.values(state.markets);
    return { open: all.filter((m) => m.status === "open").length, resolved: all.filter((m) => m.status !== "open").length, all: all.length };
  }, [state.markets]);

  const openModal = (marketId: string, outcomeId?: string) => {
    const sp = new URLSearchParams(searchParams.toString());
    sp.set("m", marketId);
    if (outcomeId) sp.set("o", outcomeId);
    else sp.delete("o");
    window.history.pushState(null, "", `?${sp.toString()}`);
  };
  const closeModal = () => {
    const sp = new URLSearchParams(searchParams.toString());
    sp.delete("m");
    sp.delete("o");
    const qs = sp.toString();
    window.history.pushState(null, "", qs ? `?${qs}` : window.location.pathname);
  };

  const me$ = state.members[me.userId];

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">{jollyName}</h1>
            {jollyDescription ? <p className="mt-1 max-w-2xl text-sm text-muted">{jollyDescription}</p> : null}
          </div>
          <span className="flex items-center gap-1.5 text-xs text-muted" title={live ? "Live updates on" : "Connecting…"}>
            <span className={`h-2 w-2 rounded-full ${live ? "bg-pine" : "bg-line"}`} aria-hidden />
            {live ? "Live" : "Connecting"}
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-surface-2 p-1 text-sm" role="group" aria-label="Filter markets">
            {(["open", "resolved", "all"] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={`rounded-lg px-3 py-1 font-medium capitalize ${filter === f ? "bg-surface text-ink shadow-sm" : "text-muted"}`}
              >
                {f === "resolved" ? "Settled" : f} <span className="num text-xs text-muted">{counts[f]}</span>
              </button>
            ))}
          </div>
          <label className="sr-only" htmlFor="market-sort">
            Sort
          </label>
          <select
            id="market-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="rounded-xl border border-line bg-surface px-3 py-1.5 text-sm"
          >
            <option value="newest">Newest</option>
            <option value="volume">Most traded</option>
            <option value="closing">Closing soon</option>
          </select>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search markets"
            aria-label="Search markets"
            className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-sm sm:max-w-xs"
          />
        </div>

        {visible.length ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((m) => (
              <MarketTile key={m.id} state={state} market={m} userId={me.userId} now={now} onOpen={openModal} />
            ))}
          </div>
        ) : (
          <EmptyState filter={filter} hasAny={counts.all > 0} jollyId={jollyId} isMarketMaker={me.isMarketMaker} />
        )}
      </section>

      <aside className="lg:pt-14">
        <Leaderboard standings={standings} prevRanks={prevRanks24h} meId={me.userId} creatorId={creatorId} jollyId={jollyId} />
      </aside>

      {openMarket ? (
        <MarketModal
          key={openMarket.id}
          state={state}
          market={openMarket}
          initialOutcomeId={initialOutcome}
          me={{ userId: me.userId, balance: me$?.balance ?? 0 }}
          now={now}
          canResolve={me.userId === creatorId || (me.canResolveOwn && me.userId === openMarket.creator_id)}
          jollyId={jollyId}
          onClose={closeModal}
          onTradeStart={() => {
            tradeWatch.current = myRank === undefined ? null : { before: myRank, foreign: false };
          }}
          onTradeFailed={() => {
            tradeWatch.current = null;
          }}
          onTraded={async (marketId) => {
            const watch = tradeWatch.current;
            await refreshMarket(marketId);
            if (!watch) return;
            clearTimeout(toastTimer.current);
            toastTimer.current = setTimeout(() => {
              if (tradeWatch.current !== watch) return;
              tradeWatch.current = null;
              const { rank, of } = latest.current;
              if (watch.foreign || rank === undefined || rank === watch.before) return;
              const up = rank < watch.before;
              track("rank_toast_shown", { direction: up ? "up" : "down" });
              setRankToast({ up, text: `${up ? "You climbed to" : "You slipped to"} #${rank} of ${of}` });
              toastTimer.current = setTimeout(() => setRankToast(null), 5000);
            }, 1200);
          }}
        />
      ) : null}

      {rankToast ? (
        <div
          role="status"
          className={`fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full px-5 py-2.5 text-sm font-semibold shadow-lg ${
            rankToast.up ? "bg-pine text-on-pine" : "bg-ink text-bg"
          }`}
        >
          {rankToast.up ? "▲" : "▼"} {rankToast.text}
        </div>
      ) : null}
    </div>
  );
}

function selectMarkets(state: BoardState, filter: Filter, sort: Sort, query: string, now: Date): Market[] {
  const q = query.trim().toLowerCase();
  const list = Object.values(state.markets).filter(
    (m) =>
      (filter === "all" || (filter === "open" ? m.status === "open" : m.status !== "open")) &&
      (!q || m.title.toLowerCase().includes(q)),
  );
  const closeKey = (m: Market) => (m.close_time && isTradable(m, now) ? new Date(m.close_time).getTime() : Number.POSITIVE_INFINITY);
  return list.sort((a, b) => {
    if (sort === "volume") return marketVolume(state, b.id) - marketVolume(state, a.id);
    if (sort === "closing") return closeKey(a) - closeKey(b);
    return b.created_at.localeCompare(a.created_at);
  });
}

function EmptyState({ filter, hasAny, jollyId, isMarketMaker }: { filter: Filter; hasAny: boolean; jollyId: string; isMarketMaker: boolean }) {
  return (
    <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
      <p className="font-display text-xl font-semibold">{hasAny ? `No ${filter === "resolved" ? "settled" : filter} markets` : "No markets yet"}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
        {hasAny
          ? "Try another filter."
          : isMarketMaker
            ? "Ask the first question. Anything your group argues about makes a good market."
            : "The Jolly's market makers haven't asked anything yet. Nudge them."}
      </p>
      {!hasAny && isMarketMaker ? (
        <Link href={`/j/${jollyId}/new`} className={buttonClass("primary", "mt-5")}>
          Create a market
        </Link>
      ) : null}
    </div>
  );
}

