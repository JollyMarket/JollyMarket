import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { loadJollyShell } from "@/lib/jolly-shell";
import { NewMarketForm } from "./new-market-form";

export const metadata: Metadata = { title: "New market" };

export default async function NewMarketPage({ params }: PageProps<"/j/[jollyId]/new">) {
  const { jollyId } = await params;
  const shell = await loadJollyShell(jollyId);
  if (!shell.isMarketMaker) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-surface p-6 text-center">
        <h1 className="font-display text-2xl font-semibold">Market makers only</h1>
        <p className="mt-2 text-sm text-muted">Ask the Jolly&apos;s creator to make you a market maker, then come back to ask your question.</p>
        <Link href={`/j/${jollyId}`} className={buttonClass("secondary", "mt-5")}>
          Back to markets
        </Link>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Ask a question</h1>
      <p className="mt-1 text-sm text-muted">Good markets are specific, time-bound and easy to judge. You (or the Jolly&apos;s creator) resolve it later.</p>
      <NewMarketForm jollyId={jollyId} />
    </div>
  );
}
