import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Card, Eyebrow, Pill } from "@/components/ui";
import sessions from "@/data/about-sessions.json";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "About",
  description:
    "How JollyMarket was made: the agentic-development story, session stats, the providers and models behind it, and the real prompts that moved the product.",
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

export default async function AboutPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const signedIn = Boolean(claims?.claims.sub);

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader signedIn={signedIn} current="about" />

      <main className="flex-1">
        <section id="made-with-agents" className="scroll-mt-8" aria-labelledby="made-title">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
            <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
              <div>
                <Eyebrow>An open build log</Eyebrow>
                <h1 id="made-title" className="heading mt-2 text-display-1">
                  How JollyMarket was made
                </h1>
              </div>
              <div className="space-y-4 text-body text-muted">
                <p>
                  JollyMarket is a side project made in <strong className="text-ink">Detroit</strong>. It exists so a group of friends can settle the arguments they already have—over fictional tokens, in private, with a scoreboard that outlasts the group chat.
                </p>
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
                  <h2 className="heading mt-2 text-display-3">Providers and models behind the work</h2>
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
                <h2 className="heading mt-2 text-display-2">The requests that moved the product</h2>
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
              <h2 className="heading text-title text-ink">What this snapshot does and does not show</h2>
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

      <SiteFooter current="about" />
    </div>
  );
}
