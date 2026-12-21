import { describe, expect, it } from "vitest";
import {
  EVIDENCE_CONTENT_TYPES,
  EvidenceError,
  MAX_INLINE_EVIDENCE_BYTES,
  contentMatches,
  decodeInlineEvidence,
  evidencePath,
  isEvidencePathFor,
  safeEvidenceName,
  sha256Hex,
} from "./evidence.ts";

const JOLLY = "aaaaaaaa-1111-4111-8111-111111111111";
const MARKET = "bbbbbbbb-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const ID = "44444444-4444-4444-8444-444444444444";

const bytes = (...xs: (number | string)[]) =>
  Uint8Array.from(xs.flatMap((x) => (typeof x === "string" ? Array.from(x, (c) => c.charCodeAt(0)) : [x])));
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));

describe("safeEvidenceName / evidencePath", () => {
  it("keeps word characters, dots and dashes", () => {
    expect(safeEvidenceName("BBC result-2026.png")).toBe("BBC_result-2026.png");
    expect(safeEvidenceName("a/../b c?.pdf")).toBe("a_.._b_c_.pdf");
  });

  it("keeps the last 80 characters and falls back to 'file'", () => {
    expect(safeEvidenceName(`${"x".repeat(100)}.png`)).toBe(`${"x".repeat(76)}.png`);
    expect(safeEvidenceName("")).toBe("file");
  });

  it("builds <jolly>/<market>/<id>-<name>", () => {
    expect(evidencePath(JOLLY, MARKET, ID, "shot 1.png")).toBe(`${JOLLY}/${MARKET}/${ID}-shot_1.png`);
  });
});

describe("isEvidencePathFor", () => {
  const good = evidencePath(JOLLY, MARKET, ID, "shot.png");

  it("accepts a path built for this market", () => {
    expect(isEvidencePathFor(good, JOLLY, MARKET)).toBe(true);
  });

  it("rejects another market or jolly", () => {
    expect(isEvidencePathFor(good, JOLLY, OTHER)).toBe(false);
    expect(isEvidencePathFor(good, OTHER, MARKET)).toBe(false);
  });

  it("rejects traversal, nesting and malformed object names", () => {
    expect(isEvidencePathFor(`${JOLLY}/${MARKET}/../${OTHER}/${ID}-x.png`, JOLLY, MARKET)).toBe(false);
    expect(isEvidencePathFor(`${JOLLY}/${MARKET}/${ID}-a/b.png`, JOLLY, MARKET)).toBe(false);
    expect(isEvidencePathFor(`${JOLLY}/${MARKET}/${ID}-`, JOLLY, MARKET)).toBe(false);
    expect(isEvidencePathFor(`${JOLLY}/${MARKET}/short-x.png`, JOLLY, MARKET)).toBe(false);
  });

  it("matches ids literally: non-uuid or uppercase ids never match", () => {
    expect(isEvidencePathFor(".*/.*/x", ".*", ".*")).toBe(false);
    expect(isEvidencePathFor(good.toUpperCase(), JOLLY.toUpperCase(), MARKET)).toBe(false);
    expect(isEvidencePathFor(good, JOLLY, MARKET.toUpperCase())).toBe(false);
  });
});

describe("sha256Hex", () => {
  it("hashes bytes and buffers to lowercase hex", async () => {
    const abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    expect(await sha256Hex(bytes("abc"))).toBe(abc);
    expect(await sha256Hex(bytes("abc").buffer)).toBe(abc);
  });
});

describe("decodeInlineEvidence", () => {
  it("decodes plain base64, data URLs and ignores whitespace", () => {
    expect(decodeInlineEvidence("aGVsbG8=")).toEqual(bytes("hello"));
    expect(decodeInlineEvidence("data:text/plain;base64,aGVs\nbG8=")).toEqual(bytes("hello"));
    expect(decodeInlineEvidence(" aGVs bG8= ")).toEqual(bytes("hello"));
  });

  it("rejects invalid base64", () => {
    for (const bad of ["aGVsbG8", "a===", "aGV$bG8=", "=aGV"]) {
      expect(() => decodeInlineEvidence(bad)).toThrow(new EvidenceError("evidence is not valid base64"));
    }
  });

  it("rejects empty evidence", () => {
    expect(() => decodeInlineEvidence("")).toThrow("evidence is empty");
    expect(() => decodeInlineEvidence("data:image/png;base64,")).toThrow("evidence is empty");
  });

  it("rejects oversize evidence before and after decoding", () => {
    const tooLong = "A".repeat((Math.ceil(MAX_INLINE_EVIDENCE_BYTES / 3) + 1) * 4);
    expect(() => decodeInlineEvidence(tooLong)).toThrow("inline evidence is limited to 2 MB; use begin_evidence_upload");
    // Longest accepted encoding decodes to one byte over the cap.
    const oneOver = "A".repeat(Math.ceil(MAX_INLINE_EVIDENCE_BYTES / 3) * 4);
    expect(() => decodeInlineEvidence(oneOver)).toThrow("inline evidence is limited to 2 MB");
  });

  it("accepts exactly the cap", () => {
    const max = new Uint8Array(MAX_INLINE_EVIDENCE_BYTES);
    expect(decodeInlineEvidence(Buffer.from(max).toString("base64"))).toHaveLength(MAX_INLINE_EVIDENCE_BYTES);
  });

  it("errors carry JM400", () => {
    try {
      decodeInlineEvidence("!");
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EvidenceError);
      expect((e as EvidenceError).code).toBe("JM400");
      expect((e as EvidenceError).name).toBe("EvidenceError");
    }
  });

  it("round-trips binary content", () => {
    const png = bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0, 255);
    expect(decodeInlineEvidence(b64(png))).toEqual(png);
  });
});

describe("contentMatches", () => {
  const samples: Record<(typeof EVIDENCE_CONTENT_TYPES)[number], Uint8Array> = {
    "image/png": bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a, 0),
    "image/jpeg": bytes(0xff, 0xd8, 0xff, 0xe0),
    "image/gif": bytes("GIF89a"),
    "image/webp": bytes("RIFF", 0, 0, 0, 0, "WEBPVP8 "),
    "application/pdf": bytes("%PDF-1.7\n"),
    "text/plain": bytes("Final score: 2–1 ✓"),
  };

  it("accepts each type's own signature and rejects every other type's", () => {
    for (const type of EVIDENCE_CONTENT_TYPES) {
      for (const [other, sample] of Object.entries(samples)) {
        // PDF and GIF headers are ASCII, so they are also valid text.
        const expected = other === type || (type === "text/plain" && /pdf|gif/.test(other));
        expect(contentMatches(sample, type), `${other} as ${type}`).toBe(expected);
      }
    }
  });

  it("rejects truncated signatures", () => {
    expect(contentMatches(bytes(0x89, "PN"), "image/png")).toBe(false);
    expect(contentMatches(bytes("RIFF", 0, 0, 0, 0, "WEB"), "image/webp")).toBe(false);
    expect(contentMatches(bytes("RIFF", 0, 0, 0, 0, "AVI "), "image/webp")).toBe(false);
  });

  it("rejects text with NUL bytes or invalid UTF-8", () => {
    expect(contentMatches(bytes("ab", 0, "cd"), "text/plain")).toBe(false);
    expect(contentMatches(bytes(0xc3, 0x28), "text/plain")).toBe(false);
  });
});
