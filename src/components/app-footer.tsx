import Link from "next/link";

const LINK = "inline-flex min-h-11 items-center underline decoration-line underline-offset-4 hover:decoration-ink sm:min-h-0";

/** Quiet footer for signed-in pages: the way back to the public site. */
export function AppFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-4 text-caption text-muted sm:px-6">
        <span>Fictional tokens, real bragging rights.</span>
        <Link href="/" className={LINK}>
          JollyMarket home
        </Link>
        <Link href="/about" className={LINK}>
          About
        </Link>
      </div>
    </footer>
  );
}
