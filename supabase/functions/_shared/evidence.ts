/**
 * Resolution evidence rules shared by the web resolve form, the `mcp` Edge Function and tests:
 * allowed types and sizes (mirroring the `evidence` bucket in 20261218000300_storage_realtime.sql),
 * object paths, hashing and content sniffing for agent uploads.
 *
 * No runtime dependencies so it runs in Node (Vitest), Deno and the browser unchanged.
 * Coverage is held at 100% (docs/testing.md).
 */

export const EVIDENCE_CONTENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
] as const;

export type EvidenceContentType = (typeof EVIDENCE_CONTENT_TYPES)[number];

/** The `evidence` bucket's file_size_limit. */
export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;

/** Cap for base64 evidence sent inside an MCP tool call; larger files use a signed upload URL. */
export const MAX_INLINE_EVIDENCE_BYTES = 2 * 1024 * 1024;

/** Bad evidence input; the message is safe to show to the caller. */
export class EvidenceError extends Error {
  readonly code = "JM400";

  constructor(message: string) {
    super(message);
    this.name = "EvidenceError";
  }
}

/** Storage-safe file name: word characters, dots and dashes only, at most the last 80 characters. */
export function safeEvidenceName(name: string): string {
  return name.replace(/[^\w.-]+/g, "_").slice(-80) || "file";
}

/** Object path inside the `evidence` bucket: `<jolly>/<market>/<id>-<safe name>`. */
export function evidencePath(jollyId: string, marketId: string, id: string, fileName: string): string {
  return `${jollyId}/${marketId}/${id}-${safeEvidenceName(fileName)}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const OBJECT_NAME_RE = /^[0-9a-f-]{36}-[A-Za-z0-9_.-]{1,80}$/;

/** True when `path` is an evidencePath() object directly under this Jolly's market. */
export function isEvidencePathFor(path: string, jollyId: string, marketId: string): boolean {
  if (!UUID_RE.test(jollyId) || !UUID_RE.test(marketId)) return false;
  const prefix = `${jollyId}/${marketId}/`;
  return path.startsWith(prefix) && OBJECT_NAME_RE.test(path.slice(prefix.length));
}

/** Lowercase hex SHA-256, matching resolution_evidence.sha256. */
export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

const INLINE_TOO_LARGE = "inline evidence is limited to 2 MB; use begin_evidence_upload";
const MAX_INLINE_BASE64_CHARS = Math.ceil(MAX_INLINE_EVIDENCE_BYTES / 3) * 4;

/** Decodes base64 (optionally a `data:<type>;base64,` URL) sent inline, enforcing the inline cap. */
export function decodeInlineEvidence(base64: string): Uint8Array {
  const b64 = base64.replace(/^data:[^;,]+;base64,/i, "").replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64) || b64.length % 4 !== 0) {
    throw new EvidenceError("evidence is not valid base64");
  }
  if (b64.length > MAX_INLINE_BASE64_CHARS) throw new EvidenceError(INLINE_TOO_LARGE);
  const bin = atob(b64);
  if (bin.length === 0) throw new EvidenceError("evidence is empty");
  if (bin.length > MAX_INLINE_EVIDENCE_BYTES) throw new EvidenceError(INLINE_TOO_LARGE);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function hasBytes(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return bytes.length >= offset + signature.length && signature.every((b, i) => bytes[offset + i] === b);
}

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const GIF = ascii("GIF8");
const RIFF = ascii("RIFF");
const WEBP = ascii("WEBP");
const PDF = ascii("%PDF-");

function isPlainText(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/** Magic-byte check that the content really is the declared type. */
export function contentMatches(bytes: Uint8Array, type: EvidenceContentType): boolean {
  switch (type) {
    case "image/png":
      return hasBytes(bytes, PNG);
    case "image/jpeg":
      return hasBytes(bytes, JPEG);
    case "image/gif":
      return hasBytes(bytes, GIF);
    case "image/webp":
      return hasBytes(bytes, RIFF) && hasBytes(bytes, WEBP, 8);
    case "application/pdf":
      return hasBytes(bytes, PDF);
    case "text/plain":
      return isPlainText(bytes);
  }
}
