/*
 * The one ornament: facets lifted from the logo (public/brand/logo-mark-simple.svg). Allowed in three
 * places only: the standings leader badge, empty states, and the seasonal band.
 */

// The logo's gold facet, M650 650 L781 780 L600 730, moved to the origin.
const GOLD_FACET = "M50 0 L181 130 L0 80 Z";

/** A single gold shard. Marks the standings leader. */
export function Shard({ className = "h-3.5 w-3.5", label }: { className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 181 130" className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={GOLD_FACET} fill="var(--gold)" />
    </svg>
  );
}

/** Three facets from the tree's lower right tier. Empty states only. */
export function ShardCluster({ className = "w-14" }: { className?: string }) {
  // Logo coordinates, viewBox cropped to x 340–781, y 470–780.
  return (
    <svg viewBox="340 470 441 310" className={className} aria-hidden>
      <path d="M600 470 L724 620 L560 580 Z" fill="var(--cranberry-deep)" />
      <path d="M380 660 L600 730 L512 780 L340 780 Z" fill="var(--cranberry-deep)" opacity="0.55" />
      <path d="M650 650 L781 780 L600 730 Z" fill="var(--gold)" />
    </svg>
  );
}

/**
 * Seasonal garnish: a thin band of alternating shards. Remove in January by deleting its call sites
 * and the `--seasonal-*` block in tokens.css.
 */
export function SeasonalBand({ className = "" }: { className?: string }) {
  return (
    <svg className={`block h-2.5 w-full ${className}`} aria-hidden preserveAspectRatio="none">
      <defs>
        <pattern id="seasonal-shards" width="40" height="10" patternUnits="userSpaceOnUse">
          <path d="M3 0 L13 10 L0 6 Z" fill="var(--seasonal-1)" />
          <path d="M23 10 L33 0 L20 4 Z" fill="var(--seasonal-2)" opacity="0.7" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#seasonal-shards)" />
    </svg>
  );
}
