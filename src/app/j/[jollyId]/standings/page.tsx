import type { Metadata } from "next";
import Link from "next/link";
import { Movement, Sparkline } from "@/components/sparkline";
import { TrackOnMount } from "@/components/track";
import { buttonClass } from "@/components/ui";
import { formatTokens } from "@/lib/format";
import { identityName } from "@/lib/identity";
import { loadJollyShell } from "@/lib/jolly-shell";
import { callRecord, gapToNext, netWorthSeries, rankMovement, standingsAt, type Standing } from "@/lib/standings";
import { loadCurrentStandings, loadStandingsHistory } from "@/lib/standings-data";

export const metadata: Metadata = { title: "Standings" };

const PERIODS = { "24h": 86_400_000, "7d": 7 * 86_400_000 } as const;
type Period = keyof typeof PERIODS;

const pct = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(1)}%`;
const who = (s: Pick<Standing, "displayName" | "username">) => identityName(s);

export default async function StandingsPage({ params, searchParams }: PageProps<"/j/[jollyId]/standings">) {
  const { jollyId } = await params;
  const period: Period = (await searchParams).period === "7d" ? "7d" : "24h";
  const [shell, standings, history] = await Promise.all([loadJollyShell(jollyId), loadCurrentStandings(jollyId), loadStandingsHistory(jollyId)]);

  const now = new Date();
  const movement = rankMovement(standings, standingsAt(history, new Date(now.getTime() - PERIODS[period])));
  const since = new Date(Math.max(new Date(history.createdAt).getTime(), now.getTime() - 14 * 86_400_000));
  const series = netWorthSeries(history, since, now, 24);
  const calls = callRecord(history.trades, history.resolutions);
  const me = standings.find((s) => s.userId === shell.userId);
  const gap = gapToNext(standings, shell.userId);
  const runnerUp = standings.find((s) => s.rank === 2);
  const podium = standings.length >= 3 ? standings.slice(0, 3) : [];

  return (
    <div className="space-y-8">
      <TrackOnMount name="standings_viewed" props={{ period, members: standings.length }} />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Standings</h1>
          <p className="mt-1 text-sm text-muted">
            Net worth is cash plus open positions at today&apos;s prices. Everyone started with {formatTokens(history.startingBalance)}.
          </p>
        </div>
        <nav className="flex rounded-xl bg-surface-2 p-1 text-sm" aria-label="Movement period">
          {(Object.keys(PERIODS) as Period[]).map((p) => (
            <Link
              key={p}
              href={`?period=${p}`}
              aria-current={p === period ? "page" : undefined}
              className={`rounded-lg px-3 py-1 font-medium ${p === period ? "bg-surface text-ink shadow-sm" : "text-muted"}`}
            >
              Moves · {p}
            </Link>
          ))}
        </nav>
      </header>

      {me && standings.length > 1 ? (
        <section className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-baseline gap-2">
            <span className="num font-display text-5xl font-semibold">#{me.rank}</span>
            <span className="text-sm text-muted">of {standings.length}</span>
          </div>
          <div className="text-sm">
            <p className="num text-lg font-semibold">
              {formatTokens(me.netWorth)} <span className={me.returnPct >= 0 ? "text-pine" : "text-cranberry"}>{pct(me.returnPct)}</span>
            </p>
            <p className="text-muted">
              {gap
                ? `${formatTokens(gap.amount)} behind ${who(gap.ahead)} for #${gap.ahead.rank}`
                : runnerUp
                  ? `Leading ${who(runnerUp)} by ${formatTokens(me.netWorth - runnerUp.netWorth)}`
                  : "Sharing the lead"}
            </p>
          </div>
          {movement[me.userId] !== undefined ? (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Movement delta={movement[me.userId]} /> since {period === "24h" ? "yesterday" : "last week"}
            </div>
          ) : null}
          <div className="ml-auto">
            <Sparkline values={series[me.userId] ?? []} width={160} height={40} label="Your net worth, last two weeks" />
          </div>
        </section>
      ) : null}

      {standings.length < 2 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
          <p className="font-display text-xl font-semibold">Standings need rivals</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted">Once friends join and start trading, this is where you find out who really knows the group.</p>
          {shell.role === "owner" ? (
            <Link href={`/j/${jollyId}/members`} className={buttonClass("primary", "mt-5")}>
              Invite people
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          {podium.length ? (
            <ol className="grid gap-3 sm:grid-cols-3" aria-label="Top three">
              {podium.map((s) => (
                <li
                  key={s.userId}
                  className={`rounded-2xl border p-4 ${s.rank === 1 ? "border-gold/50 bg-gold/10" : "border-line bg-surface"} ${s.userId === shell.userId ? "ring-2 ring-ink/10" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`num font-display text-2xl font-semibold ${s.rank === 1 ? "text-gold" : ""}`}>{s.rank === 1 ? "✦ 1" : s.rank}</span>
                    <Movement delta={movement[s.userId]} />
                  </div>
                  <p className="mt-2 truncate font-semibold">
                    {who(s)}
                    {s.userId === shell.userId ? <span className="ml-1 text-xs font-normal text-muted">you</span> : null}
                  </p>
                  <div className="mt-1 flex items-end justify-between gap-2">
                    <p className="num text-sm">
                      {formatTokens(s.netWorth)} <span className={s.returnPct >= 0 ? "text-pine" : "text-cranberry"}>{pct(s.returnPct)}</span>
                    </p>
                    <Sparkline values={series[s.userId] ?? []} />
                  </div>
                </li>
              ))}
            </ol>
          ) : null}

          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            <table className="w-full text-sm">
              <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">#</th>
                  <th className="px-2 py-2.5 font-medium">Member</th>
                  <th className="px-2 py-2.5 text-right font-medium">Net worth</th>
                  <th className="hidden px-2 py-2.5 text-right font-medium sm:table-cell">Cash</th>
                  <th className="hidden px-2 py-2.5 text-right font-medium sm:table-cell">In play</th>
                  <th className="hidden px-2 py-2.5 text-right font-medium md:table-cell" title="Resolved markets where they held the winning side">
                    Calls
                  </th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {standings.map((s) => {
                  const c = calls[s.userId];
                  return (
                    <tr key={s.userId} className={s.userId === shell.userId ? "bg-surface-2" : ""}>
                      <td className="px-4 py-3">
                        <span className="num font-semibold">{s.rank}</span> <Movement delta={movement[s.userId]} />
                      </td>
                      <td className="max-w-[10rem] truncate px-2 py-3 font-medium">
                        {who(s)}
                        {s.userId === shell.userId ? <span className="ml-1 text-xs font-normal text-muted">you</span> : null}
                        {s.userId === shell.jolly.creatorId ? <span className="ml-1 text-xs font-normal text-muted">creator</span> : null}
                      </td>
                      <td className="num px-2 py-3 text-right">
                        <span className="font-semibold">{formatTokens(s.netWorth)}</span>
                        <span className={`ml-2 text-xs ${s.returnPct >= 0 ? "text-pine" : "text-cranberry"}`}>{pct(s.returnPct)}</span>
                      </td>
                      <td className="num hidden px-2 py-3 text-right text-muted sm:table-cell">{formatTokens(s.cash)}</td>
                      <td className="num hidden px-2 py-3 text-right text-muted sm:table-cell">{formatTokens(s.positionsValue)}</td>
                      <td className="num hidden px-2 py-3 text-right md:table-cell">{c ? `${c.right}/${c.total}` : "–"}</td>
                      <td className="hidden px-4 py-3 md:table-cell">
                        <Sparkline values={series[s.userId] ?? []} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">
            Trend covers the last two weeks. Calls count resolved markets someone traded, and how many they finished holding the winner.
          </p>
        </>
      )}
    </div>
  );
}
