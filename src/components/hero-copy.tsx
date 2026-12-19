"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const DEFAULT_COPY =
  "JollyMarket gives your group a private market for the questions you argue about. Everyone gets 100 tokens. The price is the group's best guess, you can bet against it — and the standings keep score.";
const EGG_LEAD =
  "JollyMarket gives your group a private market for the questions you keep arguing about. Everyone starts with 100 tokens. The price is the group's best guess — buy in early, bet against it, or wait for a bargain, unless ";
const EGG_PHRASE = "he wanna pay full price";

// SNL "Bubu Mobile" (official upload). 2:09 is just before the "pay full price" beat.
const VIDEO_ID = "8YBeaoF_zLE";
const START_SECONDS = 129;
const CLOSE_DELAY_MS = 250;

// Easter egg: roughly 1 in 20 page loads swaps the hero copy. The roll is client-only (server snapshot is the
// default) so static output stays stable; the rolled value is memoised so re-renders don't flip it.
// NEXT_PUBLIC_FORCE_HERO_EGG=1 shows it on every load, but never on a production deployment.
const FORCE_EGG = process.env.NEXT_PUBLIC_FORCE_HERO_EGG === "1" && process.env.NEXT_PUBLIC_VERCEL_ENV !== "production";
let rolled: boolean | undefined;
const subscribe = () => () => {};
const getClient = () => (rolled ??= FORCE_EGG || Math.random() < 1 / 20);
const getServer = () => false;

export function HeroCopy() {
  const egg = useSyncExternalStore(subscribe, getClient, getServer);
  const [open, setOpen] = useState(false);
  const phrase = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const inside = (t: EventTarget | null) => phrase.current?.contains(t as Node) || box.current?.contains(t as Node);
    let closeTimer: ReturnType<typeof setTimeout> | undefined;
    // Pointer moves over the cross-origin video never reach this document, so the box stays open while the last
    // mouse move the page saw was on the phrase or the box. Anywhere else closes it after a grace period.
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (inside(e.target)) {
        clearTimeout(closeTimer);
        closeTimer = undefined;
      } else {
        closeTimer ??= setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
      }
    };
    const onDown = (e: PointerEvent) => !inside(e.target) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(closeTimer);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!egg) return <p className="mt-5 max-w-xl text-lg text-muted">{DEFAULT_COPY}</p>;

  return (
    <div className="relative mt-5 max-w-xl">
      <p className="text-lg text-muted">
        {EGG_LEAD}
        {/* Mouse hover on desktop; a tap on touch screens (which also lets the clip start with sound). */}
        <span ref={phrase} onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)} onClick={() => setOpen(true)}>
          {EGG_PHRASE}
        </span>
        .
      </p>
      {open ? (
        // pt-2 instead of a margin keeps the gap under the text inside the box's hover area.
        <div ref={box} className="absolute left-0 top-full z-20 w-[min(26rem,100%)] pt-2">
          <div className="overflow-hidden rounded-2xl border border-line bg-surface p-1 shadow-xl">
            <FullPriceClip />
          </div>
        </div>
      ) : null}
    </div>
  );
}

type YTPlayer = { playVideo(): void; mute(): void; destroy(): void };
type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      host: string;
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, number>;
      events: { onAutoplayBlocked: (e: { target: YTPlayer }) => void };
    },
  ) => YTPlayer;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubeApi: Promise<YTNamespace> | undefined;
function loadYouTube(): Promise<YTNamespace> {
  if (youtubeApi) return youtubeApi;
  if (window.YT?.Player) return (youtubeApi = Promise.resolve(window.YT));
  const { promise, resolve, reject } = Promise.withResolvers<YTNamespace>();
  const previous = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => {
    previous?.();
    resolve(window.YT!);
  };
  const script = document.createElement("script");
  script.src = "https://www.youtube.com/iframe_api";
  script.onerror = () => {
    youtubeApi = undefined;
    reject(new Error("YouTube IFrame API failed to load"));
  };
  document.head.append(script);
  return (youtubeApi = promise);
}

/**
 * Starts playing as soon as it mounts. Browsers block unmuted autoplay until the visitor has interacted with
 * the page; when that happens, play muted instead (the player's own unmute button is then one click away).
 */
function FullPriceClip() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let player: YTPlayer | undefined;
    let cancelled = false;
    // The API replaces its target with an iframe; give it a node React doesn't own.
    const target = document.createElement("div");
    host.current?.append(target);

    loadYouTube()
      .then((YT) => {
        if (cancelled) return;
        player = new YT.Player(target, {
          host: "https://www.youtube-nocookie.com",
          videoId: VIDEO_ID,
          width: "100%",
          height: "100%",
          playerVars: { autoplay: 1, start: START_SECONDS, playsinline: 1, rel: 0 },
          events: {
            onAutoplayBlocked: ({ target: p }) => {
              p.mute();
              p.playVideo();
            },
          },
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      player?.destroy();
      target.remove();
    };
  }, []);

  return <div ref={host} className="aspect-video w-full bg-black" />;
}
