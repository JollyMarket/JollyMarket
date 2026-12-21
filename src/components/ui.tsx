import type { ButtonHTMLAttributes, ComponentPropsWithoutRef, ElementType, InputHTMLAttributes, ReactNode } from "react";
import { ShardCluster } from "@/components/shard";

/*
 * The one source for buttons, cards, labels, pills and alerts. Pages pass layout classes
 * (margins, width, grid placement) and nothing visual.
 */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "yes" | "no";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-ink text-bg hover:bg-ink/85",
  secondary: "bg-surface text-ink border border-line hover:bg-surface-2",
  ghost: "text-ink hover:bg-surface-2",
  danger: "text-cranberry-deep border border-line bg-surface hover:bg-surface-2",
  // Trade buttons only: these are market data colors.
  yes: "bg-market-yes text-on-market-yes hover:bg-market-yes/90",
  no: "bg-market-no text-on-market-no hover:bg-market-no/90",
};

// Every size keeps a 44px tap target on touch layouts; `sm` tightens only from the `sm` breakpoint up.
const SIZES: Record<Size, string> = {
  sm: "min-h-11 px-3 text-small sm:min-h-9",
  md: "min-h-11 px-4 text-small",
  lg: "min-h-12 px-5 text-body",
};

export function buttonClass(variant: Variant = "primary", { size = "md", className = "" }: { size?: Size; className?: string } = {}) {
  return `inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
}

export function Button({
  variant = "primary",
  size,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, { size, className })} {...rest} />;
}

export function Field({ label, hint, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-small">
      <span className="font-medium text-ink">{label}</span>
      <input className={inputClass} {...rest} />
      {hint ? <span className="text-caption text-muted">{hint}</span> : null}
    </label>
  );
}

/** Text inputs, textareas and selects share this look. */
export const inputClass =
  "min-h-11 rounded-control border border-line bg-surface px-3.5 py-2.5 text-body text-ink placeholder:text-muted focus:border-ink disabled:opacity-60";

type CardTone = "default" | "sunken" | "dashed";
const CARD_TONES: Record<CardTone, string> = {
  default: "border border-line bg-surface",
  sunken: "border border-line bg-surface-2",
  dashed: "border border-dashed border-line bg-surface",
};

/** One border weight, one radius, no shadow. */
export function Card<T extends ElementType = "div">({
  as,
  tone = "default",
  className = "",
  children,
  ...rest
}: { as?: T; tone?: CardTone; className?: string; children: ReactNode } & Omit<ComponentPropsWithoutRef<T>, "as" | "className" | "children">) {
  const Tag: ElementType = as ?? "div";
  return (
    <Tag className={`rounded-card ${CARD_TONES[tone]} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

/** The small label above headings: sentence case, 13px, semibold, secondary ink. */
export function Eyebrow({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <p id={id} className={`text-label font-semibold text-muted ${className}`}>
      {children}
    </p>
  );
}

type PillTone = "neutral" | "gold" | "yes" | "no";
const PILL_TONES: Record<PillTone, string> = {
  neutral: "bg-surface-2 text-ink",
  gold: "bg-gold/15 text-ink",
  yes: "bg-market-yes-soft text-market-yes",
  no: "bg-market-no-soft text-market-no",
};

/** Static, non-interactive chip. `yes`/`no` are for market outcomes only. */
export function Pill({ tone = "neutral", className = "", children, title }: { tone?: PillTone; className?: string; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-chip px-2 py-0.5 text-caption font-semibold ${PILL_TONES[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function Alert({ tone = "error", children }: { tone?: "error" | "info"; children: ReactNode }) {
  const cls = tone === "error" ? "border-cranberry-deep/30 bg-surface text-cranberry-deep" : "border-line bg-surface-2 text-ink";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`rounded-control border px-3.5 py-2.5 text-small ${cls}`}>
      {children}
    </p>
  );
}

/** Initial in a circle: members, standings rows, the account menu. */
export function Avatar({ name, className = "" }: { name: string; className?: string }) {
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-small font-semibold uppercase text-ink ${className}`} aria-hidden>
      {name.slice(0, 1) || "?"}
    </span>
  );
}

/** Empty states: the shard ornament, a heading, one line, and an optional action. */
export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card tone="dashed" className="px-6 py-12 text-center">
      <ShardCluster className="mx-auto w-14" />
      <h2 className="heading mt-4 text-display-3">{title}</h2>
      <p className="mx-auto mt-2 max-w-sm text-small text-muted">{children}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </Card>
  );
}
