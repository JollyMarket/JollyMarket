/** Tiny trend line in delta colors: up when the series ends at or above where it started. */
export function Sparkline({ values, width = 96, height = 28, label }: { values: number[]; width?: number; height?: number; label?: string }) {
  if (values.length < 2) return <span className="inline-block" style={{ width, height }} aria-hidden />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => `${((i / (values.length - 1)) * (width - 2) + 1).toFixed(1)},${(height - 1 - ((v - min) / span) * (height - 2)).toFixed(1)}`)
    .join(" ");
  const up = values[values.length - 1] >= values[0];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <polyline points={pts} fill="none" stroke={up ? "var(--delta-up)" : "var(--delta-down)"} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** ▲2 / ▼1 / – rank movement chip. */
export function Movement({ delta }: { delta: number | undefined }) {
  if (delta === undefined) return <span className="text-caption text-muted" title="New since then">new</span>;
  if (delta === 0) return <span className="text-caption text-muted" aria-label="No change">–</span>;
  const up = delta > 0;
  return (
    <span className={`num text-caption font-semibold ${up ? "text-delta-up" : "text-delta-down"}`} aria-label={`${up ? "Up" : "Down"} ${Math.abs(delta)}`}>
      {up ? "▲" : "▼"}
      {Math.abs(delta)}
    </span>
  );
}
