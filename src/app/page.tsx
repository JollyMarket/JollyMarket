import Link from "next/link";
import { MarketCard, StaticOutcomes } from "@/components/market-card";
import { CtaLink } from "@/components/track";
import { Logo } from "@/components/logo";
import { StandingsRow } from "@/components/standings-row";
import { buttonClass, Card, Eyebrow } from "@/components/ui";

const SAMPLES = [
  { title: "Will the office party run past ten?", yes: 0.64, traded: 212, tag: "Party" },
  { title: "Does anyone finish the 1000-piece puzzle?", yes: 0.31, traded: 148, tag: "Family" },
  { title: "Will it snow on the 25th?", yes: 0.47, traded: 390, tag: "Weather" },
  { title: "Who brings the store-bought pie?", yes: 0.82, traded: 96, tag: "Dinner" },
  { title: "Group trip booked by February?", yes: 0.23, traded: 175, tag: "Plans" },
  { title: "Will Uncle Ray mention crypto?", yes: 0.91, traded: 260, tag: "Family" },
];

// Fictional members of a sample Jolly.
const STANDINGS = [
  { name: "Maya Fernandez", worth: 142.8, ret: 0.428, move: 0 },
  { name: "Theo Okafor", worth: 118.25, ret: 0.183, move: 2 },
  { name: "Priya Raman", worth: 96.4, ret: -0.036, move: -1 },
  { name: "Sam Lindqvist", worth: 71.1, ret: -0.289, move: -1 },
];

const STEPS = [
  { title: "Start a Jolly", body: "A private space for your group. You're the first market maker." },
  { title: "Share the invite link", body: "Only people with your link can join. Everyone starts with 100 tokens." },
  { title: "Ask, trade, climb", body: "Buying YES pushes the price up. Prices are the group's odds; the standings show who reads them best." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Logo compact />
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main navigation">
          <Link href="/about" className={buttonClass("ghost", { size: "sm" })}>
            About
          </Link>
          <CtaLink cta="nav_signin" href="/login" className={buttonClass("ghost", { size: "sm" })}>
            Sign in
          </CtaLink>
          <CtaLink cta="nav_signup" href="/signup" className={buttonClass("primary", { size: "sm" })}>
            Start a Jolly
          </CtaLink>
        </nav>
      </header>

      <main className="flex-1">
        <section>
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pt-16">
            <div>
              <h1 className="heading text-display-1">Settle it like a market.</h1>
              <p className="mt-5 max-w-xl text-title text-muted">
                JollyMarket gives your group a private, invite-only market for the questions you argue about. Everyone gets 100 tokens.
                The price is the group&apos;s best guess, you can bet against it, and the standings keep score.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <CtaLink cta="hero_create" href="/signup" className={buttonClass("primary", { size: "lg" })}>
                  Start a Jolly
                </CtaLink>
                <CtaLink cta="hero_invite" href="/login" className={buttonClass("secondary", { size: "lg" })}>
                  I have an invite
                </CtaLink>
              </div>
              <p className="mt-4 text-caption text-muted">Free. Fictional tokens only, no real money, ever.</p>
            </div>

            <div>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {SAMPLES.map((s, i) => (
                  <li key={s.title} className={i >= 4 ? "hidden sm:block" : ""}>
                    <MarketCard title={s.title} tag={s.tag} chance={s.yes} footer={<span className="num">{s.traded} tokens traded</span>}>
                      <StaticOutcomes p={s.yes} />
                    </MarketCard>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-center text-caption text-muted">Sample questions. Real Jollys are private.</p>
            </div>
          </div>
        </section>

        {/* The cookie layer. */}
        <section className="bg-band text-on-band">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="heading text-display-2">How it works</h2>
            <ol className="mt-8 grid list-decimal gap-6 pl-5 sm:grid-cols-3">
              {STEPS.map((s) => (
                <li key={s.title} className="pl-1 marker:font-semibold">
                  <h3 className="text-title font-semibold">{s.title}</h3>
                  <p className="mt-1 text-small opacity-80">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-16 sm:px-6 lg:grid-cols-2">
          <div className="min-w-0">
            <Eyebrow>Standings</Eyebrow>
            <h2 className="heading mt-2 text-display-2">Bragging rights, settled.</h2>
            <p className="mt-4 max-w-lg text-muted">
              Every Jolly has a live leaderboard. Net worth moves with every trade, so the friend who &ldquo;totally called it&rdquo; finally
              has a number, and a rank to defend. See who climbed overnight, how many calls each person got right, and exactly how far
              you are from first.
            </p>
            <ul className="mt-5 list-disc space-y-2 pl-5 text-small marker:text-muted">
              <li>Your rank, everywhere you trade</li>
              <li>Daily and weekly movers</li>
              <li>A record of who called it</li>
            </ul>
          </div>
          <Card className="min-w-0 p-5">
            <div className="flex items-baseline justify-between">
              <p className="heading text-title">Standings</p>
              <p className="text-caption text-muted">Net worth · 24h</p>
            </div>
            <ol className="mt-3 space-y-0.5">
              {STANDINGS.map((s, i) => (
                <StandingsRow key={s.name} rank={i + 1} name={s.name} avatar movement={s.move} netWorth={s.worth} returnPct={s.ret} />
              ))}
            </ol>
            <p className="mt-3 text-caption text-muted">A sample Jolly with fictional members.</p>
          </Card>
        </section>

        <section className="mx-auto grid max-w-6xl gap-6 px-4 py-16 sm:px-6 md:grid-cols-3">
          {[
            ["Always a price", "An automated market maker quotes every trade, so you never wait for a counterparty."],
            ["Private by default", "No public markets. A Jolly's questions, trades and receipts stay inside the Jolly."],
            ["Resolved with receipts", "Resolutions carry a write-up and timestamped evidence. Winning shares pay 1 token each."],
          ].map(([t, b]) => (
            <div key={t}>
              <h3 className="heading text-display-3">{t}</h3>
              <p className="mt-2 text-small text-muted">{b}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-caption text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© 2026 JollyMarket · Fictional tokens, real bragging rights.</span>
          <span className="flex gap-5">
            <Link className="underline" href="/about">
              About
            </Link>
            <a className="underline" href="mailto:hello@jollymarket.fyi">
              hello@jollymarket.fyi
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
