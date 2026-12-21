/** Token amounts: always two decimals, tabular. */
export function formatTokens(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Shares: up to two decimals, trimmed. */
export function formatShares(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** Probability as a whole percent, with "<1%" / ">99%" at the tails so 0.4% never reads as 0%. */
export function formatChance(p: number): string {
  if (p > 0 && p < 0.005) return "<1%";
  if (p < 1 && p > 0.995) return ">99%";
  return `${Math.round(p * 100)}%`;
}

/** Return as a signed percent with one decimal and a true minus sign: "+42.8%", "−3.6%". */
export function formatReturn(x: number): string {
  return `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(1)}%`;
}

/** Share price in tokens (0.00–1.00). */
export function formatPrice(p: number): string {
  return p.toFixed(2);
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "3 hours ago", "in 2 days", "just now". */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const diff = (new Date(iso).getTime() - now.getTime()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return "just now";
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, secs] of UNITS) {
    if (abs >= secs || unit === "minute") return rtf.format(Math.round(diff / secs), unit);
  }
  return "just now";
}
