import { describe, expect, it } from "vitest";
import { tokensBucket } from "./analytics-catalog";

describe("tokensBucket", () => {
  it.each([
    [0.5, "<1"],
    [1, "1-5"],
    [4.99, "1-5"],
    [5, "5-10"],
    [10, "10-25"],
    [25, "25-50"],
    [50, "50+"],
    [100, "50+"],
  ])("%s → %s", (n, b) => {
    expect(tokensBucket(n)).toBe(b);
  });
});
