import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonClass, Card, Eyebrow, Pill } from "@/components/ui";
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
  ["The answer settles the score", "The market author or Jolly creator resolves the outcome with a write-up and evidence. Each winning share pays 1 token; ambiguous markets can be cancelled and refunded."],
];

export default function AboutPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Logo compact />
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main navigation">
          <Link href="/about" aria-current="page" className={buttonClass("ghost", { size: "sm" })}>
            About
          </Link>
          <Link href="/login" className={buttonClass("ghost", { size: "sm" })}>
            Sign in
          </Link>
          <Link href="/signup" className={buttonClass("primary", { size: "sm" })}>
            Start a Jolly
          </Link>
        </nav>
      </header>

      <main className="flex-1">
        <section aria-labelledby="about-hero-title">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 pb-20 pt-12 sm:px-6 lg:grid-cols-[1fr_0.9fr] lg:items-center lg:pb-24 lg:pt-20">
            <div>
              <h1 id="about-hero-title" className="heading max-w-2xl text-display-1">
                Bring the debate. Leave with a winner.
              </h1>
              <p className="mt-6 max-w-xl text-title text-muted">
                JollyMarket turns the questions your group already argues about into private, playful prediction markets. No real money, no public audience—just 100 fictional tokens and a standing worth defending.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup" className={buttonClass("primary", { size: "lg" })}>Start a Jolly</Link>
              </div>
              <p className="mt-4 text-small text-muted">Free to play. Fictional tokens only. Invite links keep each Jolly private.</p>
            </div>

            <Card className="p-5 sm:p-7">
              <div className="flex items-center justify-between gap-4 border-b border-line pb-5">
                <div>
                  <Eyebrow>Your first Jolly</Eyebrow>
                  <p className="heading mt-1 text-display-3">The group forecast</p>
                </div>
                <Pill tone="gold">100 tokens</Pill>
              </div>
              <ol className="divide-y divide-line">
                {PARTICIPATION_STEPS.map((step) => (
                  <li key={step.number} className="grid grid-cols-[auto_1fr] gap-3 py-5">
                    <span className="num pt-0.5 text-small font-semibold text-muted">{step.number}</span>
                    <div>
                      <h2 className="heading text-title">{step.title}</h2>
                      <p className="mt-1 text-small text-muted">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="rounded-control bg-band p-4 text-on-band">
                <div className="flex items-center justify-between gap-4 text-small">
                  <span>“Will Friday dinner happen?”</span>
                  <span className="num shrink-0 font-semibold">64% chance</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-on-band/15" aria-hidden>
                  <div className="h-full w-[64%] rounded-full bg-market-yes" />
                </div>
                <p className="mt-3 text-caption opacity-80">A playful example, not a real market.</p>
              </div>
            </Card>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-8 border-y border-line bg-surface" aria-labelledby="markets-title">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
            <div className="max-w-2xl">
              <Eyebrow>Prediction markets, minus the jargon</Eyebrow>
              <h2 id="markets-title" className="heading mt-2 text-display-2">A forecast you can trade on.</h2>
              <p className="mt-5 text-title text-muted">
                A prediction market is a shared way to say “how likely do we think this is?” Instead of taking a poll once, people update the answer by trading as their confidence changes.
              </p>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {MARKET_IDEAS.map(([title, body], index) => (
                <article key={title} className="rounded-card border border-line bg-bg p-6">
                  <span className="num text-small font-semibold text-muted">{index + 1}</span>
                  <h3 className="heading mt-3 text-display-3">{title}</h3>
                  <p className="mt-3 text-small text-muted">{body}</p>
                </article>
              ))}
            </div>
            <div className="mt-8 rounded-card border border-line bg-surface-2 p-6 sm:p-7">
              <p className="text-small text-muted">
                <strong className="text-ink">The score is net worth, not just correct guesses.</strong> Cash plus the current value of open positions determines the standings. Prices come from an LMSR automated market maker, so nobody has to wait for a friend to take the other side.
              </p>
            </div>
          </div>
        </section>

        <section id="made-with-agents" className="scroll-mt-8" aria-labelledby="made-title">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
            <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
              <div>
                <Eyebrow>An open build log</Eyebrow>
                <h2 id="made-title" className="heading mt-2 text-display-2">How JollyMarket was made</h2>
              </div>
              <div className="space-y-4 text-body text-muted">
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
                  <Eyebrow>{stat.label}</Eyebrow>
                  <p className="num-display mt-3 text-display-2">{stat.value}</p>
                  <p className="mt-2 text-caption text-muted">{stat.note}</p>
                </Card>
              ))}
            </div>

            <Card className="mt-10 overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-line p-6 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <Eyebrow>Real usage metadata</Eyebrow>
                  <h3 className="heading mt-2 text-display-3">Providers and models behind the work</h3>
                </div>
                <p className="text-small text-muted">{number.format(sessions.modelCallCount)} metered calls · {compactNumber.format(sessions.totalTokens)} tokens including cache</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-170 border-collapse text-left text-small">
                  <thead className="bg-surface-2 text-label text-muted">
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
                        <td className="px-6 py-4"><Pill><ExternalLink href={model.provider ? PROVIDER_LINKS[model.provider] : undefined}>{model.provider ?? "Not recorded"}</ExternalLink></Pill></td>
                        <th scope="row" className="px-6 py-4 font-medium"><ExternalLink href={model.model ? MODEL_LINKS[model.model] : undefined}>{model.model ?? "Not recorded"}</ExternalLink></th>
                        <td className="num px-6 py-4 text-right">{number.format(model.calls)}</td>
                        <td className="num px-6 py-4 text-right" title={number.format(model.totalTokens)}>{compactNumber.format(model.totalTokens)}</td>
                        <td className="num px-6 py-4 text-right">{formatCost(model.costUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-line px-6 py-4 text-caption text-muted">
                {sessions.providers.map((provider) => (
                  <span key={provider.provider ?? "unknown"}><strong className="text-ink"><ExternalLink href={provider.provider ? PROVIDER_LINKS[provider.provider] : undefined}>{provider.provider ?? "Not recorded"}</ExternalLink></strong> · {formatCost(provider.costUsd)} across {number.format(provider.calls)} calls</span>
                ))}
              </div>
            </Card>

            <div className="mt-16 grid gap-8 lg:grid-cols-[0.55fr_1.45fr] lg:gap-14">
              <div>
                <Eyebrow>Chronological prompt re-trace</Eyebrow>
                <h3 className="heading mt-2 text-display-2">The requests that moved the product.</h3>
                <p className="mt-4 text-small text-muted">Open each entry to read the owner&apos;s actual prompt. The excerpt stays collapsed so the chronology is easy to scan.</p>
              </div>
              <ol className="space-y-4">
                {sessions.prompts.map((prompt) => {
                  const singleLine = prompt.text.replace(/\s+/g, " ").trim();
                  return (
                    <li key={prompt.number} className="grid grid-cols-[3ch_1fr] gap-3">
                      <span className="num mt-5 text-right text-small font-semibold text-muted">{prompt.number}</span>
                      <details className="group min-w-0 overflow-hidden rounded-card border border-line bg-surface">
                        <summary className="cursor-pointer list-none p-5 marker:hidden">
                          <span className="flex items-start justify-between gap-4">
                            <span>
                              <span className="text-label font-semibold text-muted">Session {prompt.session} · {date.format(new Date(prompt.at))}</span>
                              <span className="mt-2 block text-small text-ink">{singleLine.slice(0, 220)}{singleLine.length > 220 ? "…" : ""}</span>
                            </span>
                            <span className="mt-1 shrink-0 text-title text-muted transition-transform group-open:rotate-45" aria-hidden>+</span>
                          </span>
                          <span className="mt-3 inline-flex text-caption font-semibold text-ink underline decoration-line underline-offset-4"><span className="group-open:hidden">Read full prompt</span><span className="hidden group-open:inline">Collapse prompt</span></span>
                        </summary>
                        <div className="border-t border-line bg-bg/60 px-5 py-5">
                          <pre className="whitespace-pre-wrap break-words font-sans text-small text-muted">{prompt.text}</pre>
                          {prompt.redactions > 0 ? <p className="mt-4 text-caption text-muted">{prompt.redactions} conservative secret-like {prompt.redactions === 1 ? "redaction" : "redactions"} applied.</p> : null}
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ol>
            </div>

            <aside className="mt-12 rounded-card border border-line bg-surface-2 p-6 text-caption text-muted sm:p-7" aria-label="Data coverage and limitations">
              <h3 className="heading text-title text-ink">What this snapshot does—and does not—show</h3>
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
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-caption text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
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
