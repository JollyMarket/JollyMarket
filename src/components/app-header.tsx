"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/logo";
import { Shard } from "@/components/shard";
import { buttonClass } from "@/components/ui";
import { formatTokens } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

export interface AppHeaderProps {
  jolly?: { id: string; name: string };
  myJollies: { id: string; name: string }[];
  displayName: string;
  balance?: number;
  isMarketMaker?: boolean;
  /** Your standing in the current Jolly. */
  rank?: { rank: number; of: number };
}

/** Top bar for signed-in pages: logo, Jolly switcher, section nav, balance, account menu. */
export function AppHeader({ jolly, myJollies, displayName, balance, isMarketMaker, rank }: AppHeaderProps) {
  const pathname = usePathname();
  const base = jolly ? `/j/${jolly.id}` : null;
  const nav = base
    ? [
        { href: base, label: "Markets" },
        { href: `${base}/standings`, label: "Standings" },
        { href: `${base}/members`, label: "Members" },
      ]
    : [];

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
        <Logo href="/app" size="sm" compact={Boolean(jolly)} />
        {jolly ? <JollySwitcher current={jolly} all={myJollies} /> : null}
        <nav className="ml-2 hidden items-center gap-1 md:flex">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-chip px-3 py-1.5 text-small font-medium ${pathname === n.href ? "bg-surface-2 text-ink" : "text-muted hover:text-ink"}`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {base && isMarketMaker ? (
            <span className="hidden sm:block">
              <Link href={`${base}/new`} className={buttonClass("primary", { size: "sm" })}>
                New market
              </Link>
            </span>
          ) : null}
          {balance !== undefined ? (
            <span className="num hidden whitespace-nowrap rounded-control border border-line bg-surface px-3 py-1.5 text-small font-semibold sm:inline" title="Your tokens in this Jolly">
              {formatTokens(balance)} <span className="font-normal text-muted">tokens</span>
            </span>
          ) : null}
          {base && rank && rank.of > 1 ? (
            <Link
              href={`${base}/standings`}
              className={`num whitespace-nowrap rounded-control border px-2.5 py-1.5 text-small font-semibold ${rank.rank === 1 ? "border-gold/50 bg-gold/10 text-ink" : "border-line bg-surface"}`}
              title={`You're #${rank.rank} of ${rank.of} by net worth — see standings`}
              aria-label={`Rank ${rank.rank} of ${rank.of}. Open standings.`}
            >
              {rank.rank === 1 ? <Shard className="mr-1 inline h-3 w-3.5 align-baseline" /> : null}#{rank.rank}
              <span className="font-normal text-muted">/{rank.of}</span>
            </Link>
          ) : null}
          <AccountMenu displayName={displayName} />
        </div>
      </div>
      {nav.length ? (
        <nav className="flex gap-1 border-t border-line px-4 py-1.5 md:hidden">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-chip px-3 py-1 text-small font-medium ${pathname === n.href ? "bg-surface-2 text-ink" : "text-muted"}`}
            >
              {n.label}
            </Link>
          ))}
          {base && isMarketMaker ? (
            <Link href={`${base}/new`} className="ml-auto rounded-chip px-3 py-1 text-small font-semibold text-ink">
              + New market
            </Link>
          ) : null}
        </nav>
      ) : null}
    </header>
  );
}

function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function JollySwitcher({ current, all }: { current: { id: string; name: string }; all: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex max-w-44 items-center gap-1 rounded-chip border border-line bg-surface px-2.5 py-1.5 text-small font-semibold sm:max-w-xs"
      >
        <span className="truncate">{current.name}</span>
        <span aria-hidden className="text-muted">
          ▾
        </span>
      </button>
      {open ? (
        <div role="menu" className="absolute left-0 mt-2 w-64 overflow-hidden rounded-control border border-line bg-surface shadow-pop">
          {all.map((j) => (
            <Link
              key={j.id}
              role="menuitem"
              href={`/j/${j.id}`}
              onClick={() => setOpen(false)}
              className={`block truncate px-3 py-2 text-small hover:bg-surface-2 ${j.id === current.id ? "font-semibold" : ""}`}
            >
              {j.name}
            </Link>
          ))}
          <Link role="menuitem" href="/app" onClick={() => setOpen(false)} className="block border-t border-line px-3 py-2 text-small text-muted hover:bg-surface-2">
            All Jollies · create new
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function AccountMenu({ displayName }: { displayName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-2 text-small font-semibold uppercase"
      >
        {displayName.slice(0, 1) || "?"}
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 mt-2 w-48 overflow-hidden rounded-control border border-line bg-surface shadow-pop">
          <p className="truncate px-3 py-2 text-caption text-muted" title={displayName}>{displayName}</p>
          <button
            role="menuitem"
            type="button"
            className="block w-full px-3 py-2 text-left text-small hover:bg-surface-2"
            onClick={async () => {
              // Local scope: signing out here must not end the user's sessions on other devices.
              await createClient().auth.signOut({ scope: "local" });
              router.replace("/");
              router.refresh();
            }}
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
