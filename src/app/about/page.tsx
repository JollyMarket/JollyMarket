import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonClass, Card } from "@/components/ui";
import sessions from "@/data/about-sessions.json";

export const metadata: Metadata = {
  title: "About",
  description:
    "See how JollyMarket works, then explore the real, sanitized omp prompt history and model-usage statistics behind its agentic development.",
};

const number = new Intl.NumberFormat("en-US");
const compactNumber = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Detroit",
  timeZoneName: "short",
});

const LINK = "font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-gold";

const PROVIDER_LINKS: Record<string, string> = {
  anthropic: "https://www.anthropic.com",
  "opencode-go": "https://opencode.ai/console/teams",
};

const MODEL_LINKS: Record<string, string> = {
  "claude-opus-5-5": "https://www.anthropic.com/claude",
  "deepseek-v4.1-flash": "https://www.deepseek.com",
  "glm-5.3-flash": "https://z.ai",
  "jev-1.13-free": "https://typesafe.ai",
  "kimi-k3.1-pro": "https://www.moonshot.ai",
};

function ExternalLink({ href, children }: { href?: string; children: React.ReactNode }) {
  if (!href) return <>{children}</>;
  return (
    <a href={href} className="underline decoration-line underline-offset-4 hover:decoration-gold" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function formatDuration(milliseconds: number) {
  const minutes = Math.round(milliseconds / 60_000);
  const days = Math.floor(minutes / 1_440);
  const hours = Math.floor((minutes % 1_440) / 60);
  const rest = minutes % 60;
  return days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
}

function formatCost(cost: number | null) {
  if (cost === null) return "Not recorded";
  if (cost > 0 && cost < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
}

const PARTICIPATION_STEPS = [
  { number: "01", title: "Make your Jolly", body: "Create an invite-only home for your friends, family, team, or club." },
  { number: "02", title: "Ask the group chat question", body: "Turn the prediction you keep debating into a simple YES / NO market." },
  { number: "03", title: "Trade your 100 tokens", body: "Back your judgment, watch the price move, and climb the standings." },
];

const MARKET_IDEAS = [
  ["A question becomes a market", "Pick something with a clear YES or NO answer: “Will our trip be booked by February?” Everyone in the Jolly can trade it."],
  ["The price is the group's forecast", "A YES price of 65 tokens reads like a 65% chance. Buying YES pushes it up; buying NO pushes it down. An automated market maker always quotes a price."],
  ["The answer settles the score", "The Jolly creator, or a market maker they allow, resolves the outcome with a write-up and evidence, by hand or through an AI agent. Each winning share pays 1 token; ambiguous markets can be cancelled and refunded."],
];

export default function AboutPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Logo compact />
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main navigation">
          <Link href="/about" aria-current="page" className={buttonClass("ghost", "px-2.5 sm:px-4")}>
            About
          </Link>
          <Link href="/login" className={buttonClass("ghost", "px-2.5 sm:px-4")}>
            Sign in
          </Link>
          <Link href="/signup" className={buttonClass("primary", "px-3 sm:px-4")}>
            Create a Jolly
          </Link>
        </nav>
      </header>

      <main className="flex-1">
        <section className="speckle" aria-labelledby="about-hero-title">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 pb-20 pt-12 sm:px-6 lg:grid-cols-[1fr_0.9fr] lg:items-center lg:pb-24 lg:pt-20">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-muted">
                <span className="text-gold" aria-hidden>✦</span>
                Your people. Your predictions. Your bragging rights.
              </p>
              <h1 id="about-hero-title" className="mt-6 max-w-2xl font-display text-5xl font-semibold leading-[1.02] tracking-tight sm:text-7xl" style={{ fontVariationSettings: '"SOFT" 50, "opsz" 144' }}>
                Bring the debate. <span className="text-pine">Leave with a winner.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
                JollyMarket turns the questions your group already argues about into private, playful prediction markets. No real money, no public audience—just 100 fictional tokens and a standing worth defending.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup" className={buttonClass("primary", "px-5 py-3 text-base")}>Start your Jolly</Link>
                <Link href="#how-it-works" className={buttonClass("secondary", "px-5 py-3 text-base")}>See how it works</Link>
              </div>
              <p className="mt-4 text-sm text-muted">Free to play. Fictional tokens only. Invite links keep each Jolly private.</p>
            </div>

            <Card className="relative overflow-hidden p-5 shadow-[0_24px_70px_-32px_color-mix(in_srgb,var(--ink)_45%,transparent)] sm:p-7">
              <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-gold/10" aria-hidden />
              <div className="relative">
                <div className="flex items-center justify-between gap-4 border-b border-line pb-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Your first Jolly</p>
                    <p className="mt-1 font-display text-2xl font-semibold">The group forecast</p>
                  </div>
                  <span className="rounded-full bg-pine-soft px-3 py-1 text-xs font-bold text-pine">100 tokens</span>
                </div>
                <ol className="divide-y divide-line">
                  {PARTICIPATION_STEPS.map((step) => (
                    <li key={step.number} className="grid grid-cols-[2rem_1fr] gap-3 py-5">
                      <span className="num pt-0.5 text-sm font-semibold text-gold">{step.number}</span>
                      <div>
                        <h2 className="font-display text-xl font-semibold">{step.title}</h2>
                        <p className="mt-1 text-sm leading-6 text-muted">{step.body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="rounded-xl bg-band p-4 text-on-band">
                  <div className="flex items-center justify-between gap-4 text-sm">
                    <span>“Will Friday dinner happen?”</span>
                    <span className="num shrink-0 font-bold text-gold">64% YES</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-on-band/15" aria-hidden>
                    <div className="h-full w-[64%] rounded-full bg-pine" />
                  </div>
                  <p className="mt-3 text-xs opacity-70">A playful example, not a real market.</p>
                </div>
              </div>
            </Card>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-8 border-y border-line bg-surface" aria-labelledby="markets-title">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-cranberry">Prediction markets, minus the jargon</p>
              <h2 id="markets-title" className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">A forecast you can trade on.</h2>
              <p className="mt-5 text-lg leading-8 text-muted">
                A prediction market is a shared way to say “how likely do we think this is?” Instead of taking a poll once, people update the answer by trading as their confidence changes.
              </p>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {MARKET_IDEAS.map(([title, body], index) => (
                <article key={title} className="rounded-2xl border border-line bg-bg p-6">
                  <span className="num text-sm font-bold text-gold">0{index + 1}</span>
                  <h3 className="mt-5 font-display text-2xl font-semibold leading-tight">{title}</h3>
                  <p className="mt-3 text-sm leading-6 text-muted">{body}</p>
                </article>
              ))}
            </div>
            <div className="mt-8 grid gap-4 rounded-2xl border border-line bg-surface-2 p-6 sm:grid-cols-[auto_1fr] sm:items-center sm:p-7">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gold/15 font-display text-2xl text-gold" aria-hidden>✦</span>
              <p className="text-sm leading-6 text-muted">
                <strong className="text-ink">The score is net worth, not just correct guesses.</strong> Cash plus the current value of open positions determines the standings. Prices come from an LMSR automated market maker, so nobody has to wait for a friend to take the other side.
              </p>
            </div>
          </div>
        </section>

        <section id="made-with-agents" className="scroll-mt-8" aria-labelledby="made-title">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
            <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-pine">An open build log</p>
                <h2 id="made-title" className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">How JollyMarket was Made</h2>
              </div>
              <div className="space-y-4 text-base leading-7 text-muted">
                <p>
                  JollyMarket was built through <strong className="text-ink">agentic development</strong>: a human owner set the product direction and constraints, then coding agents turned those prompts into plans, database migrations, interface code, tests, and pull requests.
                </p>
                <p>
                  Agents worked through tasks by reading the repository, editing code, and running checks. Specialized <strong className="text-ink">sub-agents</strong> handled focused slices and reviews in parallel.
                </p>
                <p>
                  The review process was set up in the very first prompt: once CI and the Vercel preview were green, an adversarial sub-agent reviewed each pull request and posted feedback, the authoring agent addressed it, browser automation recorded verification screenshots, and the PR merged automatically. It mostly worked—but the first rounds of end-to-end testing surfaced real issues that the review step alone had missed, and those were fixed before the app was considered ready.
                </p>
                <p>
                  Everything was driven through <a href="https://omp.sh" className={LINK} target="_blank" rel="noopener noreferrer">omp</a>, the agent harness that ran the sessions, sub-agents, and tool calls behind this project. Huge thanks to the omp team.
                </p>
              </div>
            </div>

            <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Recorded session span", value: formatDuration(sessions.durationMs), note: "Includes idle time" },
                { label: "Primary sessions", value: number.format(sessions.sessionCount), note: `${number.format(sessions.promptCount)} owner prompts` },
                { label: "Sub-agent transcripts", value: number.format(sessions.subagentCount), note: "Focused parallel work" },
                { label: "Recorded model cost", value: formatCost(sessions.costUsd), note: "USD reported by omp" },
              ].map((stat) => (
                <Card key={stat.label} className="p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{stat.label}</p>
                  <p className="num mt-3 font-display text-4xl font-semibold">{stat.value}</p>
                  <p className="mt-2 text-xs text-muted">{stat.note}</p>
                </Card>
              ))}
            </div>

            <div className="mt-10 overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="flex flex-col gap-3 border-b border-line p-6 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">Real usage metadata</p>
                  <h3 className="mt-2 font-display text-2xl font-semibold">Providers & models behind the work</h3>
                </div>
                <p className="text-sm text-muted">{number.format(sessions.modelCallCount)} metered calls · {compactNumber.format(sessions.totalTokens)} tokens including cache</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                  <thead className="bg-surface-2 text-xs uppercase tracking-[0.1em] text-muted">
                    <tr>
                      <th scope="col" className="px-6 py-3 font-semibold">Provider</th>
                      <th scope="col" className="px-6 py-3 font-semibold">Model</th>
                      <th scope="col" className="px-6 py-3 text-right font-semibold">Calls</th>
                      <th scope="col" className="px-6 py-3 text-right font-semibold">Tokens incl. cache</th>
                      <th scope="col" className="px-6 py-3 text-right font-semibold">Recorded cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {sessions.models.map((model) => (
                      <tr key={`${model.provider}-${model.model}`}>
                        <td className="px-6 py-4"><span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold"><ExternalLink href={model.provider ? PROVIDER_LINKS[model.provider] : undefined}>{model.provider ?? "Not recorded"}</ExternalLink></span></td>
                        <th scope="row" className="px-6 py-4 font-medium"><ExternalLink href={model.model ? MODEL_LINKS[model.model] : undefined}>{model.model ?? "Not recorded"}</ExternalLink></th>
                        <td className="num px-6 py-4 text-right">{number.format(model.calls)}</td>
                        <td className="num px-6 py-4 text-right" title={number.format(model.totalTokens)}>{compactNumber.format(model.totalTokens)}</td>
                        <td className="num px-6 py-4 text-right">{formatCost(model.costUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-line px-6 py-4 text-xs text-muted">
                {sessions.providers.map((provider) => (
                  <span key={provider.provider ?? "unknown"}><strong className="text-ink"><ExternalLink href={provider.provider ? PROVIDER_LINKS[provider.provider] : undefined}>{provider.provider ?? "Not recorded"}</ExternalLink></strong> · {formatCost(provider.costUsd)} across {number.format(provider.calls)} calls</span>
                ))}
              </div>
            </div>

            <div className="mt-16 grid gap-8 lg:grid-cols-[0.55fr_1.45fr] lg:gap-14">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-cranberry">Chronological prompt re-trace</p>
                <h3 className="mt-3 font-display text-3xl font-semibold">The requests that moved the product.</h3>
                <p className="mt-4 text-sm leading-6 text-muted">Open each entry to read the owner&apos;s actual prompt. The excerpt stays collapsed so the chronology is easy to scan.</p>
              </div>
              <ol className="relative space-y-4 before:absolute before:bottom-5 before:left-[1.15rem] before:top-5 before:w-px before:bg-line">
                {sessions.prompts.map((prompt) => {
                  const singleLine = prompt.text.replace(/\s+/g, " ").trim();
                  return (
                    <li key={prompt.number} className="relative grid grid-cols-[2.3rem_1fr] gap-3">
                      <span className="num z-10 mt-5 flex h-9 w-9 items-center justify-center rounded-full border border-line bg-bg text-xs font-bold text-gold">{prompt.number}</span>
                      <details className="group min-w-0 overflow-hidden rounded-2xl border border-line bg-surface open:shadow-sm">
                        <summary className="cursor-pointer list-none p-5 marker:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                          <span className="flex items-start justify-between gap-4">
                            <span>
                              <span className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">Session {prompt.session} · {date.format(new Date(prompt.at))}</span>
                              <span className="mt-2 block text-sm leading-6 text-ink">{singleLine.slice(0, 220)}{singleLine.length > 220 ? "…" : ""}</span>
                            </span>
                            <span className="mt-1 shrink-0 text-xl text-muted transition-transform group-open:rotate-45" aria-hidden>+</span>
                          </span>
                          <span className="mt-3 inline-flex text-xs font-semibold text-pine"><span className="group-open:hidden">Read full prompt</span><span className="hidden group-open:inline">Collapse prompt</span></span>
                        </summary>
                        <div className="border-t border-line bg-bg/60 px-5 py-5">
                          <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-7 text-muted">{prompt.text}</pre>
                          {prompt.redactions > 0 ? <p className="mt-4 text-xs text-muted">{prompt.redactions} conservative secret-like {prompt.redactions === 1 ? "redaction" : "redactions"} applied.</p> : null}
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ol>
            </div>

            <aside className="mt-12 rounded-2xl border border-line bg-surface-2 p-6 text-xs leading-6 text-muted sm:p-7" aria-label="Data coverage and limitations">
              <h3 className="font-display text-lg font-semibold text-ink">What this snapshot does—and does not—show</h3>
              <p className="mt-3">
                Generated from {number.format(sessions.sessionCount)} primary and {number.format(sessions.subagentCount)} sub-agent omp transcripts available on the owner&apos;s machine, covering {date.format(new Date(sessions.sourceStartedAt))} through {date.format(new Date(sessions.sourceThrough))}. It is not a complete audit of every hour or every tool ever used. Elapsed duration includes idle time; token totals include cache reads and writes; cost is only the USD usage metadata recorded by omp and may differ from the final provider bill.
              </p>
              <p className="mt-3">
                Only text prompts from primary sessions are published. Session titles, assistant responses and thinking, tool calls and outputs, sub-agent assignments, attachments, raw transcripts, and local paths are excluded. Environment values and secret-like strings are conservatively redacted ({number.format(sessions.redactionCount)} in this snapshot). The committed JSON is reviewed before publication; visitors never receive the raw sessions.
              </p>
            </aside>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© 2026 JollyMarket · Fictional tokens, real bragging rights. Made in Detroit.</span>
          <div className="flex gap-5">
            <Link className="underline" href="/">Home</Link>
            <a className="underline" href="mailto:hello@jollymarket.fyi">hello@jollymarket.fyi</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
