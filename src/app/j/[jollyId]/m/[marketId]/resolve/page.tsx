import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prices } from "@shared/lmsr";
import { buttonClass } from "@/components/ui";
import { loadJollyShell } from "@/lib/jolly-shell";
import { createClient } from "@/lib/supabase/server";
import { ResolveForm } from "./resolve-form";

export const metadata: Metadata = { title: "Resolve market" };

export default async function ResolvePage({ params }: PageProps<"/j/[jollyId]/m/[marketId]/resolve">) {
  const { jollyId, marketId } = await params;
  const shell = await loadJollyShell(jollyId);
  const supabase = await createClient();
  const [{ data: market }, { data: outcomes }, { data: evidence }] = await Promise.all([
    supabase.from("markets").select("id, title, description, status, b, creator_id, jolly_id").eq("id", marketId).eq("jolly_id", jollyId).maybeSingle(),
    supabase.from("outcomes").select("id, label, position, q").eq("market_id", marketId).order("position"),
    supabase
      .from("resolution_evidence")
      .select("id, storage_path, file_name, content_type, size_bytes, sha256, created_at")
      .eq("market_id", marketId)
      .order("created_at"),
  ]);
  if (!market || !outcomes?.length) notFound();

  const back = `/j/${jollyId}?m=${marketId}`;
  const allowed = shell.userId === market.creator_id || shell.userId === shell.jolly.creatorId;
  if (!allowed || market.status !== "open") {
    return (
      <div className="mx-auto max-w-lg rounded-card border border-line bg-surface p-6 text-center">
        <h1 className="heading text-display-3">{market.status !== "open" ? "Already settled" : "Not yours to resolve"}</h1>
        <p className="mt-2 text-small text-muted">
          {market.status !== "open"
            ? "This market has already been resolved or cancelled."
            : "Only the Jolly's creator or the market's author can resolve or cancel it."}
        </p>
        <Link href={back} className={buttonClass("secondary", { className: "mt-5" })}>
          Back to the market
        </Link>
      </div>
    );
  }

  const ps = prices(
    outcomes.map((o) => o.q),
    market.b,
  );
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={back} className="inline-flex min-h-11 items-center text-small text-muted hover:text-ink sm:min-h-0">
        ← Back to the market
      </Link>
      <h1 className="mt-2 heading text-display-3 sm:text-display-2">Resolve: {market.title}</h1>
      {market.description ? <p className="mt-2 whitespace-pre-wrap text-small text-muted">{market.description}</p> : null}
      <ResolveForm
        jollyId={jollyId}
        marketId={marketId}
        outcomes={outcomes.map((o, i) => ({ id: o.id, label: o.label, price: ps[i] }))}
        initialEvidence={evidence ?? []}
      />
    </div>
  );
}
