/**
 * Returns `next` only if it is a same-origin absolute path, else `fallback`.
 * Blocks protocol-relative (`//evil`), backslash (`/\evil`) and scheme URLs — open-redirect guard.
 */
export function safeNext(next: string | null | undefined, fallback = "/app"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  try {
    const url = new URL(next, "http://x");
    return url.host === "x" ? url.pathname + url.search + url.hash : fallback;
  } catch {
    return fallback;
  }
}
