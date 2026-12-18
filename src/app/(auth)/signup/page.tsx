import type { Metadata } from "next";
import { safeNext } from "@/lib/safe-next";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  return <SignupForm next={safeNext(typeof sp.next === "string" ? sp.next : null)} />;
}
