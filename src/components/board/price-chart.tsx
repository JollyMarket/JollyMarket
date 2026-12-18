"use client";

import { priceHistory } from "@shared/lmsr";
import { formatChance } from "@/lib/format";
import type { Outcome, Trade } from "@/lib/board";

const SERIES = ["var(--pine)", "var(--cranberry)", "var(--gold)", "#6b8fb5", "#9a7cc4", "var(--muted)"];
const W = 640;
const H = 200;
const PAD = { l: 8, r: 40, t: 10, b: 18 };

/**
 * Price history replayed from the trade tape (PRD §9: no snapshot table).
 * Binary markets plot the first outcome only; multi-outcome plots every outcome.
 */
export function PriceChart({ outcomes, b, trades, start, now: clock }: { outcomes: Outcome[]; b: number; trades: Trade[]; start: string; now: Date }) {
  const pos = new Map(outcomes.map((o) => [o.id, o.position]));
  const ordered = [...trades].sort((x, y) => x.created_at.localeCompare(y.created_at));
  const points = priceHistory(
    outcomes.map((o) => o.initial_q),
    b,
    ordered.map((t) => ({ outcome: pos.get(t.outcome_id) ?? 0, side: t.side, shares: t.qty, at: t.created_at })),
    start,
  );
  const now = clock.toISOString();
  const series = [...points, { at: now, prices: points[points.length - 1].prices }];
  const t0 = new Date(series[0].at).getTime();
  const t1 = Math.max(new Date(now).getTime(), t0 + 1);
  const x = (at: string) => PAD.l + ((new Date(at).getTime() - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (p: number) => PAD.t + (1 - p) * (H - PAD.t - PAD.b);
  const shown = outcomes.length === 2 ? [0] : outcomes.map((_, i) => i);

  // Step lines: a price holds until the next trade.
  const path = (i: number) =>
    series
      .map((pt, k) => {
        const px = x(pt.at).toFixed(1);
        const py = y(pt.prices[i]).toFixed(1);
        if (k === 0) return `M${px},${py}`;
        return `H${px}V${py}`;
      })
      .join("");

  const last = series[series.length - 1].prices;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Price history">
        {[0.25, 0.5, 0.75].map((g) => (
          <g key={g}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(g)} y2={y(g)} stroke="var(--line)" strokeDasharray="3 4" />
            <text x={W - PAD.r + 6} y={y(g) + 4} fontSize="11" fill="var(--muted)">
              {g * 100}%
            </text>
          </g>
        ))}
        {shown.map((i) => (
          <path key={i} d={path(i)} fill="none" stroke={SERIES[i % SERIES.length]} strokeWidth="2.25" strokeLinejoin="round" />
        ))}
        {shown.map((i) => (
          <circle key={i} cx={x(now)} cy={y(last[i])} r="3.5" fill={SERIES[i % SERIES.length]} />
        ))}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {shown.map((i) => (
          <span key={i} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: SERIES[i % SERIES.length] }} aria-hidden />
            {outcomes[i].label} <span className="num font-semibold text-ink">{formatChance(last[i])}</span>
          </span>
        ))}
        <span className="ml-auto">{ordered.length === 1 ? "1 trade" : `${ordered.length} trades`}</span>
      </figcaption>
    </figure>
  );
}
