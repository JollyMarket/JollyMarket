import { describe, expect, it } from "vitest";
import { inSeason, liveLoops, SAMPLE_LOOPS, stripQuestions } from "./samples";

// Noon UTC is morning in Detroit, so these dates are the same calendar day there.
const day = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe("seasonal samples", () => {
  it("shows a seasonal question through its last day and hides it the day after", () => {
    const xmas = { from: "12-01", until: "12-25" };
    expect(inSeason(xmas, day("2026-12-25"))).toBe(true);
    expect(inSeason(xmas, day("2026-12-26"))).toBe(false);
    expect(inSeason(xmas, day("2026-11-30"))).toBe(false);
  });

  it("uses Detroit's calendar, not UTC's", () => {
    // 03:00 UTC on Dec 26 is still the evening of Dec 25 in Detroit.
    expect(inSeason({ from: "12-01", until: "12-25" }, new Date("2026-12-26T03:00:00Z"))).toBe(true);
  });

  it("wraps windows across the new year", () => {
    const newYear = { from: "12-26", until: "01-15" };
    expect(inSeason(newYear, day("2026-12-31"))).toBe(true);
    expect(inSeason(newYear, day("2027-01-15"))).toBe(true);
    expect(inSeason(newYear, day("2027-01-16"))).toBe(false);
    expect(inSeason(newYear, day("2026-12-25"))).toBe(false);
  });

  it("never puts the snow question in the strip after the 25th, and always fills five slots", () => {
    for (const iso of ["2026-12-20", "2026-12-26", "2027-03-01", "2027-07-04"]) {
      const strip = stripQuestions(day(iso));
      expect(strip).toHaveLength(5);
      expect(new Set(strip.map((q) => q.title)).size).toBe(5);
    }
    expect(stripQuestions(day("2026-12-25")).map((q) => q.title)).toContain("Will it snow on the 25th?");
    expect(stripQuestions(day("2026-12-26")).map((q) => q.title)).not.toContain("Will it snow on the 25th?");
  });

  it("drops seasonal loops out of season but always leaves some to play", () => {
    expect(liveLoops(day("2026-12-20")).map((l) => l.title)).toContain("Will the office party run past ten?");
    expect(liveLoops(day("2027-03-01")).map((l) => l.title)).not.toContain("Will the office party run past ten?");
    expect(liveLoops(day("2027-03-01")).length).toBeGreaterThan(1);
  });

  it("keeps every authored chance two-digit so the readout never changes width", () => {
    for (const loop of SAMPLE_LOOPS) {
      for (const p of [loop.start, ...loop.trades.map((t) => t.to)]) expect(p >= 10 && p <= 99).toBe(true);
    }
  });
});
