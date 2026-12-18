"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EvidenceList, type Evidence } from "@/components/evidence-list";
import { Markdown } from "@/components/markdown";
import { Alert, Button, Card } from "@/components/ui";
import { friendlyError } from "@/lib/errors";
import { formatChance } from "@/lib/format";
import { track } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/client";

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = "image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain";

async function sha256Hex(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface Props {
  jollyId: string;
  marketId: string;
  outcomes: { id: string; label: string; price: number }[];
  initialEvidence: Evidence[];
}

export function ResolveForm({ jollyId, marketId, outcomes, initialEvidence }: Props) {
  const router = useRouter();
  const [winner, setWinner] = useState<string | null>(null);
  const [writeup, setWriteup] = useState("");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [evidence, setEvidence] = useState<Evidence[]>(initialEvidence);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setError(null);
    const supabase = createClient();
    for (const file of Array.from(files)) {
      if (file.size === 0) {
        setError(`${file.name} is empty.`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        setError(`${file.name} is over 10 MB.`);
        continue;
      }
      const safe = file.name.replace(/[^\w.-]+/g, "_").slice(-80) || "file";
      const path = `${jollyId}/${marketId}/${crypto.randomUUID()}-${safe}`;
      const hash = await sha256Hex(file);
      const up = await supabase.storage.from("evidence").upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) {
        setError(`${file.name}: ${up.error.message}`);
        continue;
      }
      const { data: id, error } = await supabase.rpc("add_resolution_evidence", {
        p_market: marketId,
        p_storage_path: path,
        p_file_name: file.name.slice(0, 200),
        p_content_type: file.type || "application/octet-stream",
        p_size_bytes: file.size,
        p_sha256: hash,
      });
      if (error) {
        // Best effort: don't leave an unrecorded object behind (policy evidence_delete_orphan).
        await supabase.storage.from("evidence").remove([path]);
        setError(friendlyError(error));
        continue;
      }
      track("evidence_uploaded", {
        kind: file.type.startsWith("image/") ? "image" : file.type === "application/pdf" ? "pdf" : file.type === "text/plain" ? "text" : "other",
        size_kb: Math.round(file.size / 1024),
      });
      setEvidence((prev) => [
        ...prev,
        {
          id,
          storage_path: path,
          file_name: file.name,
          content_type: file.type,
          size_bytes: file.size,
          sha256: hash,
          created_at: new Date().toISOString(),
        },
      ]);
    }
    setUploading(false);
  }

  async function resolve() {
    const label = outcomes.find((o) => o.id === winner)?.label;
    if (!winner || !window.confirm(`Resolve as “${label}”? Winning shares pay out immediately. This can't be undone.`)) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("resolve_market", { p_market: marketId, p_winning_outcome: winner, p_writeup_md: writeup });
    if (error) {
      setError(friendlyError(error));
      setBusy(false);
      return;
    }
    track("market_resolved", { evidence_count: evidence.length, has_writeup: writeup.trim().length > 0 });
    router.push(`/j/${jollyId}?m=${marketId}`);
    router.refresh();
  }

  async function cancel() {
    if (!window.confirm("Cancel this market? Everyone gets their net cost back. This can't be undone.")) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().rpc("cancel_market", { p_market: marketId, p_reason: reason });
    if (error) {
      setError(friendlyError(error));
      setBusy(false);
      return;
    }
    track("market_cancelled", { has_reason: reason.trim().length > 0 });
    router.push(`/j/${jollyId}?m=${marketId}`);
    router.refresh();
  }

  return (
    <div className="mt-6 space-y-5">
      <Card className="p-5">
        <h2 className="font-semibold">What happened?</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Winning outcome">
          {outcomes.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={winner === o.id}
              onClick={() => setWinner(o.id)}
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${
                winner === o.id ? "border-pine bg-pine text-on-pine" : "border-line bg-surface hover:bg-surface-2"
              }`}
            >
              <span>{o.label}</span>
              <span className={`num text-xs font-normal ${winner === o.id ? "" : "text-muted"}`}>market said {formatChance(o.price)}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Write-up</h2>
          <div className="flex rounded-lg bg-surface-2 p-0.5 text-xs" role="group" aria-label="Editor mode">
            {(["write", "preview"] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
                className={`rounded-md px-2.5 py-1 font-medium capitalize ${tab === t ? "bg-surface shadow-sm" : "text-muted"}`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        {tab === "write" ? (
          <textarea
            value={writeup}
            onChange={(e) => setWriteup(e.target.value)}
            maxLength={20000}
            rows={8}
            placeholder={"Markdown welcome. What happened, how you know, links to sources.\n\n- **When:** …\n- **Source:** …"}
            aria-label="Write-up (markdown)"
            className="mt-3 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 font-mono text-sm outline-none focus:border-gold"
          />
        ) : (
          <div className="mt-3 min-h-40 rounded-xl border border-line bg-bg px-3.5 py-2.5">
            {writeup.trim() ? <Markdown>{writeup}</Markdown> : <p className="text-sm text-muted">Nothing to preview yet.</p>}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold">Evidence</h2>
        <p className="mt-1 text-xs text-muted">
          Screenshots, photos, PDFs or text — up to 10 MB each. Files are private to this Jolly, timestamped on upload and fingerprinted (SHA-256).
        </p>
        <label className={`mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line px-4 py-3 text-sm font-semibold hover:bg-surface-2 ${uploading ? "opacity-60" : ""}`}>
          <input type="file" accept={ACCEPT} multiple className="sr-only" disabled={uploading} onChange={(e) => void upload(e.target.files)} />
          {uploading ? "Uploading…" : "+ Attach files"}
        </label>
        <div className="mt-4">
          <EvidenceList items={evidence} />
        </div>
      </Card>

      {error ? <Alert>{error}</Alert> : null}

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
        <Button type="button" variant="yes" disabled={!winner || busy || uploading} onClick={resolve}>
          {busy ? "Settling…" : "Resolve and pay out"}
        </Button>
      </div>

      <details className="rounded-2xl border border-line bg-surface p-5">
        <summary className="cursor-pointer text-sm font-semibold text-cranberry">Cancel instead</summary>
        <p className="mt-2 text-sm text-muted">
          If the question turned out ambiguous or can&apos;t be judged, cancel it. Everyone gets back what they put in, minus what they already took out.
        </p>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={2000}
          rows={2}
          placeholder="Reason (shown to everyone)"
          aria-label="Cancellation reason"
          className="mt-3 w-full rounded-xl border border-line bg-bg px-3.5 py-2 text-sm outline-none focus:border-gold"
        />
        <Button type="button" variant="no" className="mt-3" disabled={busy} onClick={cancel}>
          Cancel market and refund
        </Button>
      </details>
    </div>
  );
}
