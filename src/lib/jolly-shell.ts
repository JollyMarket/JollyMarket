import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { identityName } from "@/lib/identity";
import { loadCurrentStandings } from "@/lib/standings-data";
import { createClient } from "@/lib/supabase/server";

export interface JollyShell {
  userId: string;
  displayName: string;
  jolly: { id: string; name: string; description: string | null; creatorId: string; memberCap: number };
  role: "owner" | "member";
  balance: number;
  isMarketMaker: boolean;
  /** Owner, or a market maker whose grant lets them resolve their own markets (and mint agent keys). */
  canResolveOwn: boolean;
  /** Live standing in this Jolly: rank by net worth among memberCount members. */
  rank: number;
  memberCount: number;
  myJollies: { id: string; name: string }[];
}

/**
 * Everything the /j/[jollyId] chrome needs, once per request (React cache dedupes layout + page calls).
 * RLS returns nothing for non-members, which surfaces as a 404 rather than leaking existence.
 */
export const loadJollyShell = cache(async (jollyId: string): Promise<JollyShell> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) redirect(`/login?next=/j/${jollyId}`);

  const [{ data: mine }, { data: profile }, { data: mm }, { data: resolveOwn }] = await Promise.all([
    supabase
      .from("memberships")
      .select("jolly_id, role, accounts(balance), jollies(id, name, description, creator_id, member_cap)")
      .eq("user_id", userId)
      .order("joined_at"),
    supabase.from("profiles").select("username, display_name").eq("id", userId).single(),
    supabase.rpc("is_market_maker", { p_jolly: jollyId, p_user: userId }),
    supabase.rpc("can_resolve_in_jolly", { p_jolly: jollyId }),
  ]);
  const standings = await loadCurrentStandings(jollyId);

  const here = mine?.find((m) => m.jolly_id === jollyId);
  if (!here?.jollies) notFound();
  return {
    userId,
    displayName: identityName({ displayName: profile?.display_name, username: profile?.username }, ""),
    jolly: {
      id: here.jollies.id,
      name: here.jollies.name,
      description: here.jollies.description,
      creatorId: here.jollies.creator_id,
      memberCap: here.jollies.member_cap,
    },
    role: here.role,
    balance: here.accounts?.balance ?? 0,
    isMarketMaker: Boolean(mm),
    canResolveOwn: Boolean(resolveOwn),
    rank: standings.find((s) => s.userId === userId)?.rank ?? standings.length,
    memberCount: standings.length,
    myJollies: (mine ?? []).flatMap((m) => (m.jollies ? [{ id: m.jollies.id, name: m.jollies.name }] : [])),
  };
});
