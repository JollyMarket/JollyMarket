"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MarketCard } from "@/components/market-card";
import type { SampleLoop } from "@/lib/samples";

const STEP_MS = 2600;
const LOOP_PAUSE_MS = 4500;

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/**
 * The home page's featured market, playing an authored trade sequence. No input, no network, no pricing
 * engine. Pauses off-screen and in hidden tabs; under reduced motion it shows one static frame. The card
 * has fixed-height slots, so nothing around it moves while it plays.
 */
export function SampleMarket({ loops, initial }: { loops: SampleLoop[]; initial: number }) {
  // Server render assumes motion is allowed; the client corrects it before the first tick.
  const reduced = useSyncExternalStore(subscribeReducedMotion, () => window.matchMedia("(prefers-reduced-motion: reduce)").matches, () => false);
  const pageVisible = useSyncExternalStore(subscribeVisibility, () => !document.hidden, () => true);
  const [onScreen, setOnScreen] = useState(false);
  const [loopIdx, setLoopIdx] = useState(initial);
  const [step, setStep] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const loop = loops[loopIdx];
  const running = onScreen && pageVisible && !reduced;
  useEffect(() => {
    if (!running) return;
    const done = step === loop.trades.length;
    const t = setTimeout(
      () => {
        if (!done) return setStep(step + 1);
        // Next loop: any other one, at random.
        setLoopIdx((i) => (loops.length > 1 ? (i + 1 + Math.floor(Math.random() * (loops.length - 1))) % loops.length : i));
        setStep(0);
      },
      done ? LOOP_PAUSE_MS : STEP_MS,
    );
    return () => clearTimeout(t);
  }, [running, step, loop, loops.length]);

  const shown = reduced ? loop.trades.length : step;
  const applied = loop.trades.slice(0, shown);
  const chance = (shown ? applied[shown - 1].to : loop.start) / 100;
  const traded = applied.reduce((sum, t) => sum + t.tokens, 0);
  // Newest first, three slots, always rendered so the card height never changes.
  const lines = [
    { key: `${loopIdx}-open`, text: `Market opened at ${loop.start}%` },
    ...applied.map((t, i) => ({ key: `${loopIdx}-${i}`, text: `${t.who} bought ${t.side}, ${i ? applied[i - 1].to : loop.start}% to ${t.to}%` })),
  ].reverse();

  return (
    <div ref={ref}>
      <p className="sr-only">
        Sample market: friends in a Jolly trade on a question, and each trade moves the chance of yes. The names and numbers are made up.
      </p>
      <div aria-hidden>
        <MarketCard
          title={loop.title}
          tag="Sample market"
          chance={chance}
          featured
          // One text node, and the footer's last item, so a changing count never moves anything.
          footer={<span className="num">{traded ? `${traded} tokens traded` : "No trades yet"}</span>}
        >
          {/* Slots stay put; only their text changes, and each new line fades in. Nothing moves. */}
          <ul className="mt-2 space-y-1.5 border-t border-line pt-4 text-small">
            {[0, 1, 2].map((slot) => (
              <li key={slot} className={`truncate ${slot === 0 ? "text-ink" : "text-muted"}`}>
                {lines[slot] ? (
                  <span key={lines[slot].key} className="transition-opacity duration-500 starting:opacity-0">
                    {lines[slot].text}
                  </span>
                ) : (
                  <span className="invisible">·</span>
                )}
              </li>
            ))}
          </ul>
        </MarketCard>
      </div>
    </div>
  );
}
