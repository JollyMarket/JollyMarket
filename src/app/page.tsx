import Link from "next/link";
import { CtaLink } from "@/components/track";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui";

// Nondescript sample tiles: titles are deliberately blurred — Jollies are private (PRD).
const SAMPLES = [
  { title: "Will the office party run past ten?", yes: 64, vol: 212, tag: "Party" },
  { title: "Does anyone finish the 1000-piece puzzle?", yes: 31, vol: 148, tag: "Family" },
  { title: "Will it snow on the 25th?", yes: 47, vol: 390, tag: "Weather" },
  { title: "Who brings the store-bought pie?", yes: 82, vol: 96, tag: "Dinner" },
  { title: "Group trip booked by February?", yes: 23, vol: 175, tag: "Plans" },
  { title: "Will Uncle Ray mention crypto?", yes: 91, vol: 260, tag: "Family" },
];

// Sample standings for the landing page: names blurred like the sample markets (Jollies are private).
const STANDINGS = [
  { name: "Maya Fernandez", initial: "M", worth: 142.8, ret: 42.8, move: 0 },
  { name: "Theo Okafor", initial: "T", worth: 118.25, ret: 18.3, move: 2 },
  { name: "Priya Raman", initial: "P", worth: 96.4, ret: -3.6, move: -1 },
  { name: "Sam Lindqvist", initial: "S", worth: 71.1, ret: -28.9, move: -1 },
];

const STEPS = [
  { n: "1", title: "Start a Jolly", body: "A private space for your group. You're the first market maker." },
  { n: "2", title: "Share the invite link", body: "Only people with your link can join. Everyone starts with 100 tokens." },
  { n: "3", title: "Ask, trade, climb", body: "Buying YES pushes the price up. Prices are the group's odds; the standings show who reads them best." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Logo compact />
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main navigation">
          <Link href="/about" className={buttonClass("ghost", "px-2.5 sm:px-4")}>
            About
          </Link>
          <CtaLink cta="nav_signin" href="/login" className={buttonClass("ghost", "px-2.5 sm:px-4")}>
            Sign in
          </CtaLink>
          <CtaLink cta="nav_signup" href="/signup" className={buttonClass("primary", "px-3 sm:px-4")}>
            Create a Jolly
          </CtaLink>
        </nav>
      </header>

      <main className="flex-1">
        <section className="speckle relative">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-16">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
                <span className="text-gold" aria-hidden>
                  ✦
                </span>
                Invite-only prediction markets
              </p>
              <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl" style={{ fontVariationSettings: '"SOFT" 50, "opsz" 144' }}>
                Settle it like a market.
              </h1>
              <p className="mt-5 max-w-xl text-lg text-muted">
                JollyMarket gives your group a private market for the questions you argue about. Everyone gets 100 tokens.
                The price is the group&apos;s best guess, you can bet against it — and the standings keep score.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <CtaLink cta="hero_create" href="/signup" className={buttonClass("primary", "px-5 py-3 text-base")}>
                  Create your Jolly
                </CtaLink>
                <CtaLink cta="hero_invite" href="/login" className={buttonClass("secondary", "px-5 py-3 text-base")}>
                  I have an invite
                </CtaLink>
              </div>
              <p className="mt-4 text-xs text-muted">Free. Fictional tokens only — no real money, ever.</p>
            </div>

            <div className="relative">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {SAMPLES.map((s, i) => (
                  <div
                    key={s.title}
                    className={`rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_0_rgba(0,0,0,0.03)] ${i >= 4 ? "hidden sm:block" : ""}`}
                  >
                    <div className="flex items-center justify-between text-xs text-muted">
                      <span>{s.tag}</span>
                      <span className="num">{s.vol} vol</span>
                    </div>
                    <p className="mt-2 select-none text-sm font-semibold blur-[5px]" aria-hidden>
                      {s.title}
                    </p>
                    <div className="mt-3 flex items-end justify-between">
                      <span className="num font-display text-2xl font-semibold">{s.yes}%</span>
                      <span className="text-xs text-muted">chance</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cranberry-soft">
                      <div className="h-full rounded-full bg-pine" style={{ width: `${s.yes}%` }} />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-semibold">
                      <span className="rounded-lg bg-pine-soft py-1.5 text-center text-pine">Yes</span>
                      <span className="rounded-lg bg-cranberry-soft py-1.5 text-center text-cranberry">No</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-center text-xs text-muted">Markets are private to their Jolly. These are samples.</p>
            </div>
          </div>
        </section>

        {/* The cookie layer. */}
        <section className="bg-band text-on-band">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="font-display text-3xl font-semibold">How it works</h2>
            <ol className="mt-8 grid gap-6 sm:grid-cols-3">
              {STEPS.map((s) => (
                <li key={s.n} className="rounded-2xl border border-on-band/15 p-5">
                  <span className="num inline-flex h-8 w-8 items-center justify-center rounded-full bg-gold font-semibold text-[#1c1715]">{s.n}</span>
                  <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-on-band/70">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-16 sm:px-6 lg:grid-cols-2">
          <div>
            <p className="text-sm font-semibold text-pine">Standings</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Bragging rights, settled.</h2>
            <p className="mt-4 max-w-lg text-muted">
              Every Jolly has a live leaderboard. Net worth moves with every trade, so the friend who &ldquo;totally called it&rdquo; finally
              has a number — and a rank to defend. See who climbed overnight, how many calls each person got right, and exactly how far
              you are from first.
            </p>
            <ul className="mt-5 space-y-2 text-sm">
              <li>
                <span className="text-gold" aria-hidden>
                  ✦{" "}
                </span>
                Your rank, everywhere you trade
              </li>
              <li>
                <span className="text-gold" aria-hidden>
                  ✦{" "}
                </span>
                Daily and weekly movers
              </li>
              <li>
                <span className="text-gold" aria-hidden>
                  ✦{" "}
                </span>
                A record of who called it
              </li>
            </ul>
          </div>
          <div className="rounded-3xl border border-line bg-surface p-5 shadow-[0_12px_40px_-20px_rgba(28,23,21,0.35)]">
            <div className="flex items-baseline justify-between">
              <p className="font-display text-xl font-semibold">Standings</p>
              <p className="text-xs text-muted">net worth · 24h</p>
            </div>
            <ol className="mt-3 divide-y divide-line">
              {STANDINGS.map((s, i) => (
                <li key={s.name} className={`flex items-center gap-3 py-3 ${i === 0 ? "-mx-2 rounded-xl bg-gold/10 px-2" : ""}`}>
                  <span className={`num w-5 text-center text-sm ${i === 0 ? "text-gold" : "text-muted"}`}>{i === 0 ? "✦" : i + 1}</span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold" aria-hidden>
                    {s.initial}
                  </span>
                  <span className="min-w-0 flex-1 select-none truncate font-medium blur-[4px]" aria-hidden>
                    {s.name}
                  </span>
                  <span className={`num w-6 text-xs font-semibold ${s.move > 0 ? "text-pine" : s.move < 0 ? "text-cranberry" : "text-muted"}`}>
                    {s.move > 0 ? `▲${s.move}` : s.move < 0 ? `▼${-s.move}` : "–"}
                  </span>
                  <span className="num w-16 text-right font-semibold">{s.worth.toFixed(2)}</span>
                  <span
                    className={`num w-16 rounded-full px-2 py-0.5 text-center text-xs font-semibold ${s.ret >= 0 ? "bg-pine-soft text-pine" : "bg-cranberry-soft text-cranberry"}`}
                  >
                    {s.ret >= 0 ? "+" : "−"}
                    {Math.abs(s.ret).toFixed(1)}%
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-muted">Sample Jolly. Names hidden — real standings are private to their members.</p>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-6 px-4 py-16 sm:px-6 md:grid-cols-3">
          {[
            ["Always a price", "An automated market maker quotes every trade, so you never wait for a counterparty."],
            ["Private by default", "No public markets. A Jolly's questions, trades and receipts stay inside the Jolly."],
            ["Resolved with receipts", "Resolutions carry a write-up and timestamped evidence. Winning shares pay 1 token each."],
          ].map(([t, b]) => (
            <div key={t}>
              <h3 className="font-display text-xl font-semibold">{t}</h3>
              <p className="mt-2 text-sm text-muted">{b}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© 2026 JollyMarket · Fictional tokens, real bragging rights.</span>
          <span className="flex gap-5">
            <Link className="underline" href="/about">About</Link>
            <a className="underline" href="mailto:hello@jollymarket.fyi">
              hello@jollymarket.fyi
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
