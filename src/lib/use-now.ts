import { useMemo, useSyncExternalStore } from "react";

// One shared 30 s clock for every component that shows relative times or close-time checks.
let current = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => {
    current = Date.now();
    for (const l of listeners) l();
  }, 30_000);
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/**
 * Current time that hydrates without mismatches: the server render and the hydration pass both use
 * `serverNow`, then React switches to the live clock.
 */
export function useNow(serverNow: string): Date {
  const ms = useSyncExternalStore(
    subscribe,
    () => current,
    () => Date.parse(serverNow),
  );
  return useMemo(() => new Date(ms), [ms]);
}
