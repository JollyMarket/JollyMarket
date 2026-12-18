import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "./sign-out-button";

export default async function AppHome() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("username").eq("id", data.claims.sub).maybeSingle();
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
      <header className="flex items-center justify-between">
        <Logo href="/app" />
        <SignOutButton />
      </header>
      <p className="mt-10 text-muted">Signed in as @{profile?.username ?? "…"}.</p>
    </main>
  );
}
