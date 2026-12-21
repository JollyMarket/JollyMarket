import Link from "next/link";

/** Mark + wordmark lockup. The wordmark is live text in Fraunces so it themes with light/dark. */
export function Logo({ href = "/", size = "md", compact = false }: { href?: string; size?: "sm" | "md" | "lg"; compact?: boolean }) {
  const mark = { sm: 22, md: 28, lg: 44 }[size];
  const text = { sm: "text-title", md: "text-title", lg: "text-display-2" }[size];
  return (
    <Link href={href} className="inline-flex items-center gap-2" aria-label="JollyMarket home">
      {/* eslint-disable-next-line @next/next/no-img-element -- static SVG, no optimization needed */}
      <img src={size === "lg" ? "/brand/logo-mark.svg" : "/brand/logo-mark-simple.svg"} alt="" width={mark} height={mark} />
      <span className={`heading ${text} tracking-tight text-ink ${compact ? "hidden sm:inline" : ""}`}>
        JollyMarket
      </span>
    </Link>
  );
}
