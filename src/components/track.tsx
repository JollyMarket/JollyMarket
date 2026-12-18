"use client";

import Link from "next/link";
import { useEffect, useRef, type ComponentProps } from "react";
import { track } from "@/lib/analytics";
import type { EventProps } from "@/lib/analytics-catalog";

/** Fires one analytics event when a server-rendered page mounts. */
export function TrackOnMount<N extends keyof EventProps>({ name, props }: { name: N; props: EventProps[N] }) {
  // StrictMode replays effects in development; the ref survives that replay, so this fires once.
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    (track as (n: N, p: EventProps[N]) => void)(name, props);
    // Once per mount; props are serializable page facts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

/** Link that records which landing-page CTA was used. */
export function CtaLink({ cta, ...rest }: ComponentProps<typeof Link> & { cta: EventProps["landing_cta_clicked"]["cta"] }) {
  return <Link {...rest} onClick={() => track("landing_cta_clicked", { cta })} />;
}
