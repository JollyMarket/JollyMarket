import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { formatTokens } from "@/lib/format";
import { loadJollyShell } from "@/lib/jolly-shell";
import { createClient } from "@/lib/supabase/server";
import { InvitePanel, type InviteRow, type InviteStatus } from "./invite-panel";
import { LocalDate } from "./local-date";
import { MarketMakersPanel } from "./market-makers-panel";

export const metadata: Metadata = { title: "Members" };

export default async function MembersPage({ params }: PageProps<"/j/[jollyId]/members">) {
  const { jollyId } = await params;
  const shell = await loadJollyShell(jollyId);
  const isOwner = shell.role === "owner";
  const supabase = await createClient();
  const now = new Date();

  const [{ data: memberships }, { data: grants }, { data: invites }] = await Promise.all([
    supabase
      .from("memberships")
      .select("user_id, role, accounts(balance), profiles(username, display_name)")
      .eq("jolly_id", jollyId)
      .order("joined_at"),
    supabase
      .from("market_maker_grants")
      .select("user_id, expires_at")
      .eq("jolly_id", jollyId)
      .is("revoked_at", null)
      .or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`),
    isOwner
      ? supabase
          .from("invites")
          .select("id, code, created_at, expires_at, max_uses, use_count, revoked_at")
          .eq("jolly_id", jollyId)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: null }),
  ]);

  const liveGrant = new Map((grants ?? []).map((g) => [g.user_id, { expiresAt: g.expires_at }]));
  const members = (memberships ?? []).map((m) => ({
    userId: m.user_id,
    username: m.profiles?.username ?? "",
    name: m.profiles?.display_name || m.profiles?.username || "Unknown",
    role: m.role,
    balance: m.accounts?.balance ?? 0,
    isCreator: m.user_id === shell.jolly.creatorId,
    grant: liveGrant.get(m.user_id) ?? null,
  }));

  const inviteRows: InviteRow[] = (invites ?? []).map((i) => ({
    id: i.id,
    code: i.code,
    expiresAt: i.expires_at,
    maxUses: i.max_uses,
    useCount: i.use_count,
    status: inviteStatus(i, now),
  }));

  return (
    <div className={isOwner ? "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]" : "mx-auto max-w-3xl"}>
      <section aria-labelledby="members-heading">
        <div className="flex items-baseline justify-between gap-3">
          <h1 id="members-heading" className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Members
          </h1>
          <p className="num text-sm text-muted">
            {members.length} / {shell.jolly.memberCap}
          </p>
        </div>
        <Card className="mt-4 overflow-hidden">
          <div className="flex justify-between border-b border-line px-4 py-2 text-xs font-medium uppercase tracking-wide text-muted sm:px-5">
            <span>Member</span>
            <span>Balance</span>
          </div>
          <ul className="divide-y divide-line">
            {members.map((m) => (
              <li key={m.userId} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <span
                  aria-hidden
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold uppercase"
                >
                  {m.name.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="truncate font-semibold">{m.name}</span>
                    {m.username && m.name !== m.username ? <span className="truncate text-sm text-muted">@{m.username}</span> : null}
                    {m.userId === shell.userId ? <span className="text-xs text-muted">(you)</span> : null}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {m.role === "owner" ? (
                      <span className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-xs font-medium">Creator</span>
                    ) : null}
                    {m.isCreator || m.grant ? (
                      <span className="rounded-full bg-pine-soft px-2 py-0.5 text-xs font-medium text-pine">
                        {m.isCreator || !m.grant?.expiresAt ? (
                          "Market maker"
                        ) : (
                          <>
                            Market maker until <LocalDate iso={m.grant.expiresAt} />
                          </>
                        )}
                      </span>
                    ) : null}
                  </div>
                </div>
                <span className="num shrink-0 text-right font-semibold">
                  <span className="text-gold" aria-hidden>
                    ✦{" "}
                  </span>
                  {formatTokens(m.balance)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <p className="mt-3 text-xs text-muted">Balances are cash on hand; open positions aren&apos;t counted until markets settle.</p>
      </section>

      {isOwner ? (
        <div className="flex flex-col gap-6">
          <InvitePanel jollyId={jollyId} invites={inviteRows} full={members.length >= shell.jolly.memberCap} />
          <MarketMakersPanel
            jollyId={jollyId}
            members={members
              .filter((m) => !m.isCreator)
              .map((m) => ({ userId: m.userId, name: m.name, username: m.username, grant: m.grant }))}
          />
        </div>
      ) : null}
    </div>
  );
}

function inviteStatus(
  i: { revoked_at: string | null; expires_at: string | null; max_uses: number | null; use_count: number },
  now: Date,
): InviteStatus {
  if (i.revoked_at) return "revoked";
  if (i.expires_at && new Date(i.expires_at) <= now) return "expired";
  if (i.max_uses !== null && i.use_count >= i.max_uses) return "used up";
  return "active";
}
