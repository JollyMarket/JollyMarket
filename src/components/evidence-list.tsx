"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export interface Evidence {
  id: string;
  storage_path: string;
  file_name: string;
  content_type: string;
  size_bytes: number;
  sha256: string;
  created_at: string;
  /** Page the evidence captures (agents set it; http/https only, enforced in SQL). */
  source_url: string | null;
  agent_key_id: string | null;
}

const SIGNED_URL_TTL = 60 * 10;

/** Private-bucket evidence with short-lived signed URLs, upload timestamp and content hash. */
export function EvidenceList({ items }: { items: Evidence[] }) {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!items.length) return;
    let cancelled = false;
    void createClient()
      .storage.from("evidence")
      .createSignedUrls(
        items.map((i) => i.storage_path),
        SIGNED_URL_TTL,
      )
      .then(({ data }) => {
        if (cancelled || !data) return;
        setUrls(Object.fromEntries(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : []))));
      });
    return () => {
      cancelled = true;
    };
  }, [items]);

  if (!items.length) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((e) => {
        const url = urls[e.storage_path];
        return (
          <li key={e.id} className="overflow-hidden rounded-xl border border-line bg-surface">
            {e.content_type.startsWith("image/") && url ? (
              <a href={url} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- signed private URL, not optimizable */}
                <img src={url} alt={e.file_name} className="h-36 w-full object-cover" />
              </a>
            ) : null}
            <div className="p-3 text-xs">
              {url ? (
                <a href={url} target="_blank" rel="noopener noreferrer" className="block truncate font-semibold text-ink underline">
                  {e.file_name}
                </a>
              ) : (
                <span className="block truncate font-semibold">{e.file_name}</span>
              )}
              <p className="mt-1 text-muted">
                Uploaded <time dateTime={e.created_at}>{new Date(e.created_at).toISOString().replace("T", " ").slice(0, 19)} UTC</time> ·{" "}
                {(e.size_bytes / 1024).toFixed(0)} KB
              </p>
              <p className="mt-0.5 truncate font-mono text-[10px] text-muted" title={`SHA-256 ${e.sha256}`}>
                sha256 {e.sha256}
              </p>
              {e.source_url || e.agent_key_id ? (
                <p className="mt-0.5 truncate text-muted">
                  {e.source_url ? (
                    <>
                      Source:{" "}
                      <a href={e.source_url} target="_blank" rel="noopener nofollow noreferrer" className="underline" title={e.source_url}>
                        {new URL(e.source_url).hostname}
                      </a>
                    </>
                  ) : null}
                  {e.source_url && e.agent_key_id ? " · " : null}
                  {e.agent_key_id ? "added by agent" : null}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
