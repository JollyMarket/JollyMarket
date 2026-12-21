import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { Shard } from "@/components/shard";
import { Card, Eyebrow, Pill } from "@/components/ui";
import { formatTokens } from "@/lib/format";
import { identityName } from "@/lib/identity";
import { loadCurrentStandings } from "@/lib/standings-data";
import { createClient } from "@/lib/supabase/server";
import { CreateJollyForm } from "./create-jolly-form";

export const metadata: Metadata = { title: "Your Jollies" };

export default async function AppHome() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) redirect("/login?next=/app");

  const [{ data: memberships }, { data: profile }] = await Promise.all([
    supabase
      .from("memberships")
      .select("role, accounts(balance), jollies(id, name, description, memberships(count))")
      .eq("user_id", userId)
      .order("joined_at"),
    supabase.from("profiles").select("username, display_name").eq("id", userId).single(),
  ]);

  const jollies = (memberships ?? []).flatMap((m) =>
    m.jollies
      ? [
          {
            id: m.jollies.id,
            name: m.jollies.name,
            description: m.jollies.description,
            members: m.jollies.memberships[0]?.count ?? 0,
            role: m.role,
            balance: m.accounts?.balance ?? 0,
          },
        ]
      : [],
  );
  const displayName = identityName({ displayName: profile?.display_name, username: profile?.username }, "");
  // Toy scale: a handful of Jollies per user, each a few small queries (cached per request).
  const ranks = new Map(
    await Promise.all(
      jollies.map(async (j) => {
        const s = await loadCurrentStandings(j.id);
        const mine = s.find((x) => x.userId === userId);
        return [j.id, mine ? { rank: mine.rank, of: s.length, netWorth: mine.netWorth } : null] as const;
      }),
    ),
  );

  return (
    <>
      <AppHeader myJollies={jollies.map(({ id, name }) => ({ id, name }))} displayName={displayName} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {jollies.length ? (
          <>
            <h1 className="heading text-display-2">Your Jollies</h1>
            <p className="mt-1 text-muted">Pick a Jolly to trade in, or start a new one for another crowd.</p>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {jollies.map((j) => (
                <li key={j.id}>
                  <Link
                    href={`/j/${j.id}`}
                    className="flex h-full flex-col rounded-card border border-line bg-surface p-5 transition-colors hover:border-muted/50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="heading min-w-0 break-words text-title leading-tight">{j.name}</h2>
                      <RoleBadge role={j.role} />
                    </div>
                    {j.description ? <p className="mt-2 line-clamp-2 text-small text-muted">{j.description}</p> : null}
                    <div className="mt-auto flex items-end justify-between gap-3 pt-5 text-small">
                      <span className="text-muted">
                        {(() => {
                          const r = ranks.get(j.id);
                          return r && r.of > 1 ? (
                            <Pill tone={r.rank === 1 ? "gold" : "neutral"} className="num mr-2">
                              {r.rank === 1 ? <Shard className="h-3 w-3.5" label="Leader" /> : null}#{r.rank} of {r.of}
                            </Pill>
                          ) : null;
                        })()}
                        <span className="num">{j.members}</span> {j.members === 1 ? "member" : "members"}
                      </span>
                      <span className="text-right">
                        <span className="block text-caption text-muted">Your cash</span>
                        <span className="num font-semibold">{formatTokens(j.balance)}</span>
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
              <li>
                <Card className="h-full border-dashed p-5">
                  <h2 className="heading text-title">Start a Jolly</h2>
                  <p className="mt-1 text-small text-muted">A new private market for a different group.</p>
                  <div className="mt-4">
                    <CreateJollyForm />
                  </div>
                </Card>
              </li>
            </ul>
          </>
        ) : (
          <div className="mx-auto max-w-lg py-4 sm:py-10">
            <Eyebrow>Welcome{displayName ? `, ${displayName}` : ""}</Eyebrow>
            <h1 className="heading mt-2 text-display-2">Start your first Jolly</h1>
            <p className="mt-3 text-muted">
              A Jolly is a private prediction market for your group — family, friends, the office. Everyone who joins gets 100
              tokens to trade on the questions you argue about, and the prices become the group&apos;s odds.
            </p>
            <Card className="mt-6 p-5 sm:p-6">
              <CreateJollyForm />
            </Card>
            <p className="mt-5 text-small text-muted">
              Looking for someone else&apos;s Jolly? Jollies are invite-only — ask its creator for their invite link and open it
              while signed in.
            </p>
          </div>
        )}
      </main>
      <AppFooter />
    </>
  );
}

function RoleBadge({ role }: { role: "owner" | "member" }) {
  return role === "owner" ? (
    <Pill tone="gold" className="shrink-0">
      Creator
    </Pill>
  ) : (
    <Pill className="shrink-0 text-muted">Member</Pill>
  );
}
