import type { Metadata } from "next";
import Link from "next/link";
import { TrackOnMount } from "@/components/track";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { buttonClass, Card } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { JoinButton } from "./join-button";

export async function generateMetadata({ params }: PageProps<"/invite/[code]">): Promise<Metadata> {
  const { code } = await params;
  const supabase = await createClient();
  const { data: preview } = await supabase.rpc("invite_preview", { p_code: code }).maybeSingle();
  const valid = Boolean(preview?.is_valid);
  const name = valid ? preview?.jolly_name : null;
  const members = valid ? (preview?.member_count ?? 0) : null;
  const title = name ? `Join ${name}` : "Join a Jolly";
  const description = name
    ? `${members} ${members === 1 ? "member is" : "members are"} already trading. You're invited to join ${name} on JollyMarket.`
    : "JollyMarket turns the questions your group argues about into private prediction markets.";
  return {
    title,
    description,
    robots: { index: false },
    openGraph: { title: name ? `${title} · JollyMarket` : title, description, type: "website", siteName: "JollyMarket" },
    twitter: { card: "summary_large_image", title: name ? `${title} · JollyMarket` : title, description },
  };
}

export default async function InvitePage({ params }: PageProps<"/invite/[code]">) {
  const { code } = await params;
  const supabase = await createClient();
  const [{ data: claims }, { data: preview }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.rpc("invite_preview", { p_code: code }).maybeSingle(),
  ]);
  const signedIn = Boolean(claims?.claims.sub);
  const home = signedIn ? "/app" : "/";
  const next = encodeURIComponent(`/invite/${code}`);

  if (!preview) {
    return (
      <Shell>
        <TrackOnMount name="invite_viewed" props={{ state: "not_found", signed_in: signedIn }} />
        <DeadEnd title="We couldn't find that invite" home={home}>
          Double-check the link you were sent — or ask whoever shared it for a fresh one.
        </DeadEnd>
      </Shell>
    );
  }

  if (preview.already_member) {
    // accept_invite returns the Jolly id without side effects when the caller is already a member;
    // invite_preview deliberately doesn't expose ids.
    const { data: jollyId } = await supabase.rpc("accept_invite", { p_code: code });
    return (
      <Shell>
        <TrackOnMount name="invite_viewed" props={{ state: "member", signed_in: signedIn }} />
        <Card className="p-6 text-center">
          <p className="text-small text-muted">You&apos;re already in</p>
          <h1 className="mt-1 break-words heading text-display-3">{preview.jolly_name}</h1>
          <Link href={jollyId ? `/j/${jollyId}` : "/app"} className={buttonClass("primary", { className: "mt-6 w-full" })}>
            Open {preview.jolly_name}
          </Link>
        </Card>
      </Shell>
    );
  }

  if (!preview.is_valid) {
    return (
      <Shell>
        <TrackOnMount name="invite_viewed" props={{ state: "invalid", signed_in: signedIn }} />
        <DeadEnd title="This invite has run its course" home={home}>
          The link may have expired, been switched off, or hit its limit — or the Jolly is full. Ask the person who invited you
          for a new one.
        </DeadEnd>
      </Shell>
    );
  }

  const members = preview.member_count;
  return (
    <Shell>
      <TrackOnMount name="invite_viewed" props={{ state: "valid", signed_in: signedIn }} />
      <Card className="p-6 text-center">
        <p className="text-small text-muted">
          <span className="font-medium text-ink">{preview.inviter}</span> invited you to
        </p>
        <h1 className="mt-1 break-words heading text-display-2">{preview.jolly_name}</h1>
        <p className="mt-2 text-small text-muted">
          <span className="num">{members}</span> {members === 1 ? "member" : "members"} already trading
        </p>
        <p className="mt-5 rounded-control bg-surface-2 px-4 py-3 text-small">
          Everyone starts with <span className="num font-semibold">100</span> tokens to bet on the group&apos;s questions.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          {signedIn ? (
            <JoinButton code={code} jollyName={preview.jolly_name} />
          ) : (
            <>
              <Link href={`/signup?next=${next}`} className={buttonClass("primary")}>
                Create an account to join
              </Link>
              <Link href={`/login?next=${next}`} className={buttonClass("secondary")}>
                I already have an account
              </Link>
            </>
          )}
        </div>
      </Card>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-10 sm:py-16">
      <Logo size="md" />
      <div className="mt-8 w-full max-w-sm">{children}</div>
      <p className="mt-10 text-caption text-muted">
        Need a hand?{" "}
        <a className="inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-0" href="mailto:hello@jollymarket.fyi">
          hello@jollymarket.fyi
        </a>
      </p>
    </main>
  );
}

function DeadEnd({ title, home, children }: { title: string; home: string; children: ReactNode }) {
  return (
    <Card className="p-6 text-center">
      <h1 className="heading text-display-3">{title}</h1>
      <p className="mt-3 text-small text-muted">{children}</p>
      <Link href={home} className={buttonClass("secondary", { className: "mt-6 w-full" })}>
        {home === "/app" ? "Back to your Jollies" : "Go to JollyMarket"}
      </Link>
    </Card>
  );
}
