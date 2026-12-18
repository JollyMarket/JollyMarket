"use client";

import { useSyncExternalStore } from "react";

const DEFAULT_COPY =
  "JollyMarket gives your group a private market for the questions you argue about. Everyone gets 100 tokens. The price is the group's best guess, you can bet against it — and the standings keep score.";
const EGG_COPY = "He wanna pay full price, he wanna pay full price 🎶";

// Easter egg: roughly 1 in 20 page loads swaps the hero copy. The roll is client-only (server snapshot is the
// default) so static output stays stable; the rolled value is memoised so re-renders don't flip it.
let rolled: string | undefined;
const subscribe = () => () => {};
const getClient = () => (rolled ??= Math.random() < 1 / 20 ? EGG_COPY : DEFAULT_COPY);
const getServer = () => DEFAULT_COPY;

export function HeroCopy() {
  const copy = useSyncExternalStore(subscribe, getClient, getServer);
  return <p className="mt-5 max-w-xl text-lg text-muted">{copy}</p>;
}
