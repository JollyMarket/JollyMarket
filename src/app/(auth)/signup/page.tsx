import type { Metadata } from "next";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);

  // A visitor arriving from an invite sees whose Jolly they're joining (name and member count only)
  // before the form asks them for anything.
  const inviteCode = next.startsWith("/invite/") ? next.slice("/invite/".length).split(/[/?#]/)[0] : "";
  let invite: { jollyName: string; memberCount: number } | null = null;
  if (inviteCode) {
    const { data: preview } = await (await createClient()).rpc("invite_preview", { p_code: inviteCode }).maybeSingle();
    if (preview?.is_valid && !preview.already_member) invite = { jollyName: preview.jolly_name, memberCount: preview.member_count };
  }

  return <SignupForm next={next} invite={invite} />;
}
