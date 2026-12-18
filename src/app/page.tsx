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

const STEPS = [
  { n: "1", title: "Start a Jolly", body: "A private space for your group. You're the first market maker." },
  { n: "2", title: "Share the invite link", body: "Only people with your link can join. Everyone starts with 100 tokens." },
  { n: "3", title: "Ask, trade, settle", body: "Buying YES pushes the price up. Prices are the group's odds. Resolve with receipts." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-2">
          <CtaLink cta="nav_signin" href="/login" className={buttonClass("ghost")}>
            Sign in
          </CtaLink>
          <CtaLink cta="nav_signup" href="/signup" className={buttonClass("primary")}>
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
                The price is the group&apos;s best guess — and you can bet against it.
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
          <a className="underline" href="mailto:hello@jollymarket.fyi">
            hello@jollymarket.fyi
          </a>
        </div>
      </footer>
    </div>
  );
}
