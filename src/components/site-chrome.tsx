import Link from "next/link";
import { Logo } from "@/components/logo";
import { SeasonalBand } from "@/components/shard";
import { CtaLink } from "@/components/track";
import { buttonClass } from "@/components/ui";

/**
 * Header for the public pages. Keeps the wordmark down to 360px; About moves to the footer on small
 * screens. Signed-in visitors get a way back to their Jollys instead of Sign in.
 */
export function SiteHeader({ signedIn, current }: { signedIn: boolean; current?: "about" }) {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4">
      <Logo size="sm" />
      <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main navigation">
        <span className="hidden sm:block">
          <Link href="/about" aria-current={current === "about" ? "page" : undefined} className={buttonClass("ghost", { size: "sm" })}>
            About
          </Link>
        </span>
        {signedIn ? (
          <>
            <Link href="/app" className={buttonClass("ghost", { size: "sm" })}>
              Your Jollys
            </Link>
            <Link href="/app" className={buttonClass("primary", { size: "sm" })}>
              Start a Jolly
            </Link>
          </>
        ) : (
          <>
            <CtaLink cta="nav_signin" href="/login" className={buttonClass("ghost", { size: "sm" })}>
              Sign in
            </CtaLink>
            <CtaLink cta="nav_signup" href="/signup" className={buttonClass("primary", { size: "sm" })}>
              Start a Jolly
            </CtaLink>
          </>
        )}
      </nav>
    </header>
  );
}

// 44px tall on touch layouts.
const FOOTER_LINK = "inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-0";

export function SiteFooter({ current }: { current?: "home" | "about" }) {
  return (
    <footer>
      <SeasonalBand />
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-caption text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© 2026 JollyMarket · Fictional tokens, real bragging rights. Made in Detroit.</span>
          <span className="flex gap-5">
            {current === "home" ? null : (
              <Link className={FOOTER_LINK} href="/">
                Home
              </Link>
            )}
            {current === "about" ? null : (
              <Link className={FOOTER_LINK} href="/about">
                About
              </Link>
            )}
            <a className={FOOTER_LINK} href="mailto:hello@jollymarket.fyi">
              hello@jollymarket.fyi
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
