/** Maps RPC / Edge Function errors (custom JMxxx SQLSTATEs, see docs/data-model.md) to user-facing copy. */
const BY_CODE: Record<string, string> = {
  JM400: "That request doesn't look right.",
  JM401: "Please sign in again.",
  JM402: "You don't have enough tokens for that.",
  JM403: "You don't have permission to do that.",
  JM404: "We couldn't find that.",
  JM409: "Things changed while you were deciding — try again.",
  JM500: "Something went wrong on our side.",
  "23514": "One of those values isn't allowed.",
  "23505": "That's already taken.",
};

export interface ErrorLike {
  code?: string | null;
  message?: string | null;
}

/** Prefer the server's specific message for JMxxx errors (they are written for users); else a generic line. */
export function friendlyError(e: ErrorLike | null | undefined): string {
  if (!e) return "Something went wrong.";
  if (e.code?.startsWith("JM") && e.message && e.code !== "JM500") {
    return e.message.charAt(0).toUpperCase() + e.message.slice(1) + (/[.!?]$/.test(e.message) ? "" : ".");
  }
  return (e.code && BY_CODE[e.code]) ?? e.message ?? "Something went wrong.";
}
