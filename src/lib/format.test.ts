import { describe, expect, it } from "vitest";
import { friendlyError } from "./errors";
import { formatChance, formatPrice, formatRelative, formatReturn, formatShares, formatTokens } from "./format";

describe("format", () => {
  it("tokens and shares", () => {
    expect(formatTokens(1234.5)).toBe("1,234.50");
    expect(formatTokens(0)).toBe("0.00");
    expect(formatShares(17.12345)).toBe("17.12");
    expect(formatShares(3)).toBe("3");
    expect(formatPrice(0.645)).toBe("0.65");
  });

  it("returns carry a sign and a typographic minus", () => {
    expect(formatReturn(0.428)).toBe("+42.8%");
    expect(formatReturn(-0.036)).toBe("−3.6%");
    expect(formatReturn(0)).toBe("+0.0%");
  });

  it("chance never rounds a live tail to 0% or 100%", () => {
    expect(formatChance(0.5)).toBe("50%");
    expect(formatChance(0.004)).toBe("<1%");
    expect(formatChance(0.996)).toBe(">99%");
    expect(formatChance(0)).toBe("0%");
    expect(formatChance(1)).toBe("100%");
  });

  it("relative time", () => {
    const now = new Date("2026-12-18T12:00:00Z");
    expect(formatRelative("2026-12-18T11:59:50Z", now)).toBe("just now");
    expect(formatRelative("2026-12-18T09:00:00Z", now)).toBe("3 hours ago");
    expect(formatRelative("2026-12-20T12:00:00Z", now)).toBe("in 2 days");
    expect(formatRelative("2026-12-18T11:58:00Z", now)).toBe("2 minutes ago");
  });
});

describe("friendlyError", () => {
  it("uses server copy for JMxxx, generic copy otherwise", () => {
    expect(friendlyError({ code: "JM402", message: "insufficient balance" })).toBe("Insufficient balance.");
    expect(friendlyError({ code: "JM500", message: "ledger txn x does not balance" })).toBe("Something went wrong on our side.");
    expect(friendlyError({ code: "23505", message: "duplicate key" })).toBe("That's already taken.");
    expect(friendlyError({ message: "Network down" })).toBe("Network down");
    expect(friendlyError(null)).toBe("Something went wrong.");
  });
});
