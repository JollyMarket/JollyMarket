import Link from "next/link";
import { ChanceBar, ChanceReadout } from "@/components/market-card";
import { SampleMarket } from "@/components/sample-market";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { StandingsRow } from "@/components/standings-row";
import { CtaLink } from "@/components/track";
import { buttonClass, Card, Eyebrow } from "@/components/ui";
import { liveLoops, stripQuestions } from "@/lib/samples";
import { createClient } from "@/lib/supabase/server";

// Fictional members of a sample Jolly; the same names trade in the sample market.
const STANDINGS = [
  { name: "Maya Fernandez", worth: 142.8, ret: 0.428, move: 0 },
  { name: "Theo Okafor", worth: 118.25, ret: 0.183, move: 2 },
  { name: "Priya Raman", worth: 96.4, ret: -0.036, move: -1 },
  { name: "Sam Lindqvist", worth: 71.1, ret: -0.289, move: -1 },
];

// The one explanation of how JollyMarket works.
const STEPS = [
  {
    title: "Start a Jolly and share the link",
    body: "A private space for your group. Only people with your invite link can join, and everyone starts with 100 fictional tokens.",
  },
  {
    title: "Ask what you're arguing about",
    body: "Any question with a clear answer becomes a market. Its price is the group's odds: YES at 64 tokens reads as a 64% chance.",
  },
  {
    title: "Trade, settle, climb",
    body: "Buying YES pushes the price up; buying NO pushes it down. When the answer is in, each winning share pays 1 token and the standings show who read the room.",
  },
];

const TRUST = [
  ["Always a price", "An automated market maker quotes every trade, so nobody waits for a friend to take the other side."],
  ["Private by default", "No public markets. A Jolly's questions, trades and receipts stay inside the Jolly."],
  ["Resolved with receipts", "Every resolution comes with a write-up and timestamped evidence, so the winner is never in dispute."],
];

export default async function Home() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const signedIn = Boolean(claims?.claims.sub);
  const now = new Date();
  const loops = liveLoops(now);
  const questions = stripQuestions(now);

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader signedIn={signedIn} />

      <main className="flex-1">
        <section aria-labelledby="hero-title" className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,calc(var(--spacing)*104))] lg:items-center lg:gap-16 lg:pb-20 lg:pt-16">
          <div>
            <h1 id="hero-title" className="heading max-w-[18ch] text-display-1">
              <span className="block">Bring the debate.</span>
              <span className="block">Leave with a winner.</span>
            </h1>
            <p className="mt-6 max-w-[64ch] text-title text-muted">
              JollyMarket turns the questions your group already argues about into invite-only prediction markets. No real money, no
              public audience: just 100 fictional tokens each, odds that move with every trade, and standings worth defending.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {signedIn ? (
                <>
                  <Link href="/app" className={buttonClass("primary", { size: "lg" })}>
                    Start a Jolly
                  </Link>
                  <Link href="/app" className={buttonClass("secondary", { size: "lg" })}>
                    Your Jollys
                  </Link>
                </>
              ) : (
                <>
                  <CtaLink cta="hero_create" href="/signup" className={buttonClass("primary", { size: "lg" })}>
                    Start a Jolly
                  </CtaLink>
                  <CtaLink cta="hero_invite" href="/login" className={buttonClass("secondary", { size: "lg" })}>
                    I have an invite
                  </CtaLink>
                </>
              )}
            </div>
            <p className="mt-4 text-caption text-muted">Free to play. Fictional tokens only, never real money.</p>
          </div>
          {/* Request time picks the first loop, so visitors land on different markets without a hydration mismatch. */}
          <SampleMarket loops={loops} initial={now.getTime() % loops.length} />
        </section>

        <section aria-labelledby="questions-title" className="border-y border-line bg-surface-2">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <h2 id="questions-title" className="sr-only">
              Sample questions
            </h2>
            <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0 lg:pb-0">
              {questions.map((q) => (
                <li key={q.title} className="w-[72%] shrink-0 snap-start sm:w-[40%] lg:w-auto">
                  <Card className="flex h-full flex-col p-4">
                    <p className="line-clamp-3 min-h-[3lh] text-small font-semibold">{q.title}</p>
                    <ChanceReadout p={q.chance} className="mt-3" />
                    <ChanceBar p={q.chance} className="mt-2" />
                  </Card>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-caption text-muted">Sample questions. Real Jollys are private.</p>
          </div>
        </section>

        <section aria-labelledby="how-title" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <Eyebrow>How it works</Eyebrow>
          <h2 id="how-title" className="heading mt-2 text-display-2">
            Prediction markets, minus the jargon
          </h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <p className="num text-small font-semibold text-muted">{i + 1}</p>
                <h3 className="heading mt-2 text-display-3">{s.title}</h3>
                <p className="mt-3 max-w-[48ch] text-body text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="standings-title" className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 sm:px-6 lg:grid-cols-2 lg:pb-20">
          <div className="min-w-0">
            <Eyebrow>Standings</Eyebrow>
            <h2 id="standings-title" className="heading mt-2 text-display-2">
              Bragging rights, settled
            </h2>
            <p className="mt-4 max-w-[60ch] text-body text-muted">
              Every Jolly has a live leaderboard. Net worth moves with every trade, so the friend who &ldquo;totally called it&rdquo; finally
              has a number, and a rank to defend.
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
          </Card>
        </section>

        <section aria-label="Why JollyMarket" className="border-t border-line">
          <ul className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-3">
            {TRUST.map(([title, body]) => (
              <li key={title}>
                <h3 className="heading text-display-3">{title}</h3>
                <p className="mt-2 text-small text-muted">{body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="closing-title" className="bg-band text-on-band">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-center md:justify-between">
            <h2 id="closing-title" className="heading max-w-[24ch] text-display-2">
              Your group chat already has the questions.
            </h2>
            {signedIn ? (
              <Link href="/app" className={buttonClass("secondary", { size: "lg", className: "shrink-0" })}>
                Start a Jolly
              </Link>
            ) : (
              <CtaLink cta="closing_create" href="/signup" className={buttonClass("secondary", { size: "lg", className: "shrink-0" })}>
                Start a Jolly
              </CtaLink>
            )}
          </div>
        </section>
      </main>

      <SiteFooter current="home" />
    </div>
  );
}
