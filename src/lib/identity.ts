/** Human-facing identity: prefer a nonblank display name, with the internal username only as a fallback. */
export function identityName(
  identity: { displayName?: string | null; username?: string | null },
  fallback = "Unknown",
): string {
  const displayName = identity.displayName?.trim();
  if (displayName) return displayName;
  return identity.username?.trim() || fallback;
}
