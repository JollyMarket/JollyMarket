import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND_HEX } from "@/lib/brand-colors";
import { createClient } from "@/lib/supabase/server";

// Invite link previews show only what the invite page already shows a visitor: the Jolly's name and
// member count. No market titles, no member names, nothing private.
export const alt = "An invitation to join a Jolly on JollyMarket";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const C = BRAND_HEX.light;

// The mark is embedded as a data URI so rendering needs no network call and cannot be SSRF-blocked.
let markPromise: Promise<string> | null = null;
function markDataUri() {
  markPromise ??= readFile(join(process.cwd(), "public/brand/logo-mark.png")).then((buf) => `data:image/png;base64,${buf.toString("base64")}`);
  return markPromise;
}

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [supabase, mark] = await Promise.all([createClient(), markDataUri()]);
  const { data: preview } = await supabase.rpc("invite_preview", { p_code: code }).maybeSingle();
  const valid = Boolean(preview?.is_valid);
  const name = valid ? preview?.jolly_name : null;
  const members = valid ? (preview?.member_count ?? 0) : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: C["--brand-cream"],
          padding: 72,
          color: C["--brand-ink"],
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <img src={mark} width={56} height={56} alt="" />
          <span style={{ fontSize: 36, fontWeight: 700, letterSpacing: "-0.02em" }}>JollyMarket</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <span style={{ fontSize: 28, color: C["--brand-ink-2"] }}>You&apos;re invited to join</span>
          <span style={{ fontSize: name && name.length > 28 ? 72 : 96, fontWeight: 700, lineHeight: 1.05, letterSpacing: "-0.03em" }}>
            {name ?? "a Jolly"}
          </span>
          {members !== null ? (
            <span style={{ fontSize: 28, color: C["--brand-ink-2"] }}>
              {members} {members === 1 ? "member" : "members"} already trading · 100 fictional tokens each
            </span>
          ) : (
            <span style={{ fontSize: 28, color: C["--brand-ink-2"] }}>Private prediction markets for friends</span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: `2px solid ${C["--brand-line"]}`, paddingTop: 24, fontSize: 24, color: C["--brand-ink-2"] }}>
          <span>Fictional tokens, real bragging rights.</span>
          <span style={{ color: C["--brand-gold-ink"], fontWeight: 600 }}>jollymarket.fyi</span>
        </div>
      </div>
    ),
    size,
  );
}
