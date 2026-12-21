import type { ReactNode } from "react";
import { Card } from "@/components/ui";
import { formatChance, formatPrice } from "@/lib/format";

/** "64% chance", inline. Tabular so it can change in place without shifting. */
export function ChanceReadout({ p, large = false, className = "" }: { p: number; large?: boolean; className?: string }) {
  return (
    <p className={className}>
      <span className={`num font-semibold ${large ? "text-display-1" : "text-display-3"}`}>{formatChance(p)}</span>{" "}
      <span className={`${large ? "text-title" : "text-small"} text-muted`}>chance</span>
    </p>
  );
}

/** Probability bar. Animates with a transform, so it never triggers layout. */
export function ChanceBar({ p, className = "" }: { p: number; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-surface-2 ${className}`} aria-hidden>
      <div
        className="h-full w-full origin-left rounded-full bg-market-yes transition-transform duration-700 ease-out"
        style={{ transform: `scaleX(${Math.min(1, Math.max(0, p))})` }}
      />
    </div>
  );
}

/** Yes/No prices as static pills, for samples where nothing is clickable. */
export function StaticOutcomes({ p }: { p: number }) {
  return (
    <div className="flex gap-2 text-caption font-semibold" aria-label={`Yes ${formatPrice(p)}, No ${formatPrice(1 - p)} tokens per share`}>
      <span className="num rounded-chip bg-market-yes-soft px-2 py-1 text-market-yes" aria-hidden>
        Yes {formatPrice(p)}
      </span>
      <span className="num rounded-chip bg-market-no-soft px-2 py-1 text-market-no" aria-hidden>
        No {formatPrice(1 - p)}
      </span>
    </div>
  );
}

/**
 * One market, everywhere: the board, the home-page samples, /design. The question is clamped to two
 * lines with both lines reserved, so cards in a row share a height.
 */
export function MarketCard({
  title,
  tag,
  chance,
  onOpen,
  children,
  footer,
  featured = false,
  className = "",
}: {
  title: string;
  /** The one market a page is built around: roomier, with a large readout. */
  featured?: boolean;
  /** Small context line above the question. */
  tag?: ReactNode;
  /** YES probability for binary markets; omitted for multi-outcome or settled markets. */
  chance?: number;
  /** Makes the question a button that opens the market. */
  onOpen?: () => void;
  /** Actions or status: real buttons in the app, StaticOutcomes in samples. */
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const heading = `line-clamp-2 min-h-[2lh] font-semibold leading-snug ${featured ? "text-title" : "text-body"}`;
  return (
    <Card as="article" className={`flex h-full flex-col ${featured ? "p-5 sm:p-6" : "p-4"} ${className}`}>
      {tag ? <div className="mb-1.5 text-caption text-muted">{tag}</div> : null}
      <h3>
        {onOpen ? (
          <button type="button" onClick={onOpen} className={`${heading} w-full text-left hover:underline hover:decoration-line hover:underline-offset-4`}>
            {title}
          </button>
        ) : (
          <span className={heading}>{title}</span>
        )}
      </h3>
      {chance !== undefined ? (
        <div className={featured ? "mt-4" : "mt-3"}>
          <ChanceReadout p={chance} large={featured} />
          <ChanceBar p={chance} className={featured ? "mt-3" : "mt-2"} />
        </div>
      ) : null}
      <div className="mt-3 flex-1">{children}</div>
      {footer ? <footer className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">{footer}</footer> : null}
    </Card>
  );
}
