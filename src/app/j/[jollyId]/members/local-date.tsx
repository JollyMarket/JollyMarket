"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Date + time in the viewer's timezone. The server (and hydration pass) renders UTC so markup matches,
 * then the client re-renders in local time.
 */
export function LocalDate({ iso }: { iso: string }) {
  const local = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const date = new Date(iso);
  const opts: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    year: date.getUTCFullYear() === new Date().getUTCFullYear() ? undefined : "numeric",
    hour: "numeric",
    minute: "2-digit",
  };
  return (
    <time dateTime={iso} title={date.toISOString()}>
      {date.toLocaleString("en-US", local ? opts : { ...opts, timeZone: "UTC", timeZoneName: "short" })}
    </time>
  );
}
