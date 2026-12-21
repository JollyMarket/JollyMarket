import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { ChanceBar, ChanceReadout, MarketCard, StaticOutcomes } from "@/components/market-card";
import { SeasonalBand, Shard, ShardCluster } from "@/components/shard";
import { Movement, Sparkline } from "@/components/sparkline";
import { RankMark, ReturnPct, StandingsRow } from "@/components/standings-row";
import { Alert, Avatar, Button, buttonClass, Card, EmptyState, Eyebrow, Field, Pill } from "@/components/ui";
import { formatPrice, formatTokens } from "@/lib/format";

// Hidden reference: every token and component in every state. Not linked, not indexed.
export const metadata: Metadata = { title: "Design system", robots: { index: false, follow: false } };

const BRAND = [
  ["--bg", "Cream", "Page background"],
  ["--surface", "Paper", "Cards, inputs"],
  ["--surface-2", "Paper 2", "Sunken areas, chips"],
  ["--line", "Line", "Borders, dividers"],
  ["--ink", "Ink", "Text, primary buttons"],
  ["--muted", "Secondary ink", "Secondary text, labels"],
  ["--gold", "Gold", "Ornament fills only"],
  ["--gold-ink", "Gold ink", "Focus ring"],
  ["--cranberry-deep", "Deep cranberry", "Errors, destructive actions"],
  ["--evergreen", "Logo evergreen", "The logo, nowhere else"],
  ["--band", "Band", "The inverted cookie layer"],
] as const;

const DATA = [
  ["--market-yes", "Market yes", "Yes prices, probability bars"],
  ["--market-yes-soft", "Market yes soft", "Yes chips"],
  ["--market-no", "Market no", "No prices"],
  ["--market-no-soft", "Market no soft", "No chips"],
  ["--delta-up", "Delta up", "Rank and value gains"],
  ["--delta-down", "Delta down", "Rank and value losses"],
] as const;

const TYPE = [
  ["text-display-1", "heading", "Bring the debate."],
  ["text-display-2", "heading", "Bragging rights, settled."],
  ["text-display-3", "heading", "Always a price"],
  ["text-title", "", "Lead paragraphs and card titles."],
  ["text-body", "", "Body copy. Everyone starts with 100 tokens, and the price is the group's best guess."],
  ["text-small", "", "Dense UI text, table cells and helper copy."],
  ["text-label", "font-semibold text-muted", "The small label above headings"],
  ["text-caption", "text-muted", "Fine print, metadata and chip text"],
] as const;

const ROWS = [
  { name: "Maya Fernandez", worth: 142.8, ret: 0.428, move: 0 },
  { name: "Theo Okafor", worth: 118.25, ret: 0.183, move: 2 },
  { name: "Priya Raman", worth: 96.4, ret: -0.036, move: -1 },
  { name: "Sam Lindqvist", worth: 71.1, ret: -0.289, move: "new" as const },
];

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-10">
      <h2 className="heading text-display-3">{title}</h2>
      {note ? <p className="mt-1 max-w-2xl text-small text-muted">{note}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Swatches({ items }: { items: readonly (readonly [string, string, string])[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([token, name, use]) => (
        <li key={token} className="flex items-center gap-3">
          <span className="h-12 w-12 shrink-0 rounded-control border border-line" style={{ background: `var(${token})` }} aria-hidden />
          <span className="min-w-0 text-small">
            <span className="block font-semibold">{name}</span>
            <code className="text-caption text-muted">{token}</code>
            <span className="block text-caption text-muted">{use}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function DesignPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <Logo />
      <h1 className="heading mt-8 text-display-2">Design system</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Every token and component in every state. Tokens live in <code>src/app/tokens.css</code>; components in{" "}
        <code>src/components</code>. <code>npm run check:tokens</code> keeps raw values out of everything else.
      </p>

      <Section title="Brand color" note="Chrome, text and decoration. Green and red never appear here.">
        <Swatches items={BRAND} />
      </Section>

      <Section title="Data color" note="Only on prices, probability bars, deltas and Yes/No. Never seasonal, never decorative.">
        <Swatches items={DATA} />
      </Section>

      <Section title="Type scale" note="Six display and body steps, plus label and caption for UI chrome. Fraunces for headings, Inter for everything else.">
        <ul className="space-y-5">
          {TYPE.map(([size, extra, sample]) => (
            <li key={size} className="grid gap-1 sm:grid-cols-[calc(var(--spacing)*36)_1fr] sm:items-baseline">
              <code className="text-caption text-muted">{size}</code>
              <span className={`${size} ${extra}`}>{sample}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="Numbers"
        note="num: Inter tabular figures, for columns and anything that changes in place. num-display: Fraunces, for standalone static figures only (it has no tabular figures)."
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <Card className="p-5">
            <Eyebrow>num, in a column</Eyebrow>
            <ul className="mt-3 space-y-1 text-right">
              {[142.8, 118.25, 96.4, 7.1, 1111.11].map((n) => (
                <li key={n} className="num">
                  {formatTokens(n)}
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5">
            <Eyebrow>num-display, standalone</Eyebrow>
            <p className="num-display mt-3 text-display-1">#1</p>
            <p className="num-display text-display-2">2d 14h</p>
          </Card>
        </div>
      </Section>

      <Section title="Small label" note="One style above every heading: sentence case, 13px, semibold, secondary ink. No pills, sparkles or tracked capitals.">
        <Eyebrow>Prediction markets, minus the jargon</Eyebrow>
        <p className="heading mt-2 text-display-3">A forecast you can trade on.</p>
      </Section>

      <Section title="Buttons" note="One radius. Every size keeps a 44px tap target on touch layouts. Yes and No are trade buttons only.">
        <div className="space-y-4">
          {(["primary", "secondary", "ghost", "danger", "yes", "no"] as const).map((variant) => (
            <div key={variant} className="flex flex-wrap items-center gap-3">
              <code className="w-24 text-caption text-muted">{variant}</code>
              <Button variant={variant} size="sm">
                Small
              </Button>
              <Button variant={variant}>Medium</Button>
              <Button variant={variant} size="lg">
                Large
              </Button>
              <Button variant={variant} disabled>
                Disabled
              </Button>
              <span className={buttonClass(variant, { className: "focus-ring" })}>Focused</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Fields and alerts">
        <div className="grid max-w-md gap-4">
          <Field label="Jolly name" placeholder="The Holiday Crew" />
          <Field label="With a hint" defaultValue="Office party" hint="Shown to everyone you invite." />
          <Field label="Disabled" defaultValue="Can't touch this" disabled />
          <Alert>That invite has expired. Ask for a new link.</Alert>
          <Alert tone="info">Saved. Your link is ready to share.</Alert>
        </div>
      </Section>

      <Section title="Cards and pills" note="One border weight, one radius, no shadow. Only floating layers (menus, dialogs, toasts) use shadow-pop.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5 text-small">Default card</Card>
          <Card tone="sunken" className="p-5 text-small">
            Sunken card
          </Card>
          <Card tone="dashed" className="p-5 text-small">
            Dashed card
          </Card>
          <div className="rounded-card bg-surface p-5 text-small shadow-pop">Floating layer (shadow-pop)</div>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Pill>Neutral</Pill>
          <Pill tone="gold">Creator</Pill>
          <Pill tone="yes">Resolved: Yes</Pill>
          <Pill tone="no">Resolved: No</Pill>
          <Avatar name="Maya" />
        </div>
      </Section>

      <Section title="Market card" note="Question clamped to two lines with both reserved, so a row of cards shares a height.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <MarketCard title="Will the office party run past ten?" tag="Sample, static" chance={0.64} footer={<span className="num">212 tokens traded</span>}>
            <StaticOutcomes p={0.64} />
          </MarketCard>
          <MarketCard
            title="Does anyone finish the 1000-piece puzzle before New Year's Day, or does it go back in the box again?"
            tag="Interactive, long question"
            chance={0.31}
            footer={<span>Closes in 3 days</span>}
          >
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Yes", 0.31],
                ["No", 0.69],
              ].map(([label, p], i) => (
                <span
                  key={label}
                  className={`flex min-h-11 items-center justify-between rounded-control px-3 text-small font-semibold ${i === 0 ? "bg-market-yes-soft text-market-yes" : "bg-market-no-soft text-market-no"}`}
                >
                  <span>{label}</span>
                  <span className="num">{formatPrice(p as number)}</span>
                </span>
              ))}
            </div>
          </MarketCard>
          <MarketCard title="Who brings the store-bought pie?" tag="Multi-outcome" footer={<span className="num">96 tokens traded</span>}>
            <ul className="space-y-1 text-small">
              {[
                ["Aunt June", "54%"],
                ["Theo", "31%"],
                ["Nobody, it's homemade", "15%"],
              ].map(([who, p]) => (
                <li key={who} className="flex justify-between">
                  <span>{who}</span>
                  <span className="num font-semibold">{p}</span>
                </li>
              ))}
            </ul>
          </MarketCard>
          <MarketCard title="Will it snow on the 25th?" tag="Resolved">
            <Pill tone="yes" className="text-small">
              <span aria-hidden>✓</span> Resolved: Yes
            </Pill>
          </MarketCard>
          <MarketCard title="Group trip booked by February?" tag="Cancelled">
            <Pill className="text-small text-muted">Cancelled · refunded</Pill>
          </MarketCard>
          <Card className="p-4">
            <Eyebrow>Readout and bar alone</Eyebrow>
            <ChanceReadout p={0.47} className="mt-2" />
            <ChanceBar p={0.47} className="mt-2" />
          </Card>
        </div>
      </Section>

      <Section title="Standings" note="The leader gets the shard badge. Highlighted row is you. Movement and return use delta colors.">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
          <Card className="p-4">
            <ol className="space-y-0.5">
              {ROWS.map((r, i) => (
                <StandingsRow key={r.name} rank={i + 1} name={r.name} avatar movement={r.move} netWorth={r.worth} returnPct={r.ret} me={i === 2} />
              ))}
            </ol>
          </Card>
          <Card className="space-y-3 p-4 text-small">
            <p className="flex flex-wrap items-center gap-3">
              <span className="w-5 text-center">
                <RankMark rank={1} />
              </span>
              <RankMark rank={2} />
              <Movement delta={2} />
              <Movement delta={-1} />
              <Movement delta={0} />
              <Movement delta={undefined} />
              <ReturnPct value={0.183} />
              <ReturnPct value={-0.036} />
            </p>
            <p className="flex items-center gap-4">
              <Sparkline values={[100, 104, 101, 112, 118]} />
              <Sparkline values={[100, 97, 99, 90, 84]} />
            </p>
          </Card>
        </div>
      </Section>

      <Section title="Ornament" note="Facets from the logo. Allowed in three places: the standings leader badge, empty states and the seasonal band.">
        <div className="grid gap-6 sm:grid-cols-3">
          <Card className="flex items-center justify-center p-6">
            <Shard className="h-8 w-10" />
          </Card>
          <Card className="flex items-center justify-center p-6">
            <ShardCluster className="w-24" />
          </Card>
          <Card className="flex flex-col justify-center p-6">
            <SeasonalBand />
            <p className="mt-2 text-caption text-muted">Seasonal band, removable in January.</p>
          </Card>
        </div>
        <div className="mt-6">
          <EmptyState title="Standings need rivals" action={<Button size="sm">Invite people</Button>}>
            Once friends join and start trading, this is where you find out who really knows the group.
          </EmptyState>
        </div>
      </Section>
    </main>
  );
}
