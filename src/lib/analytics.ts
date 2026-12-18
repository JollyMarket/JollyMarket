"use client";

import type { EventName, EventProps } from "./analytics-catalog";
import { createClient } from "./supabase/client";

const ANON_KEY = "jm_anon_id";

/** Dev and preview deployments share the production project (ADR-008); tag events so funnels can filter. */
const ENV = process.env.NEXT_PUBLIC_VERCEL_ENV ?? "development";

/** Stable per-browser id so pre-signup and post-signup events can be stitched into funnels. */
function anonId(): string | null {
  try {
    let id = localStorage.getItem(ANON_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(ANON_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/**
 * Fire-and-forget product event → `track_event` RPC (ADR-009). Never throws and never blocks the UI;
 * the signed-in user is attached server-side from the session. Page views come from Vercel Analytics.
 */
export function track<N extends EventName>(name: N, ...props: EventProps[N] extends Record<string, never> ? [] : [EventProps[N]]) {
  if (typeof window === "undefined") return;
  void createClient()
    .rpc("track_event", {
      p_name: name,
      p_props: { ...(props[0] ?? {}), _env: ENV } as never,
      p_path: window.location.pathname,
      p_anon_id: anonId() ?? undefined,
    })
    .then(({ error }) => {
      if (error && process.env.NODE_ENV !== "production") console.warn(`track(${name}) failed: ${error.message}`);
    });
}
