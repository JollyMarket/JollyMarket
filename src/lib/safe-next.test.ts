import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it.each([
    ["/j/abc?m=1", "/j/abc?m=1"],
    ["/invite/xyz", "/invite/xyz"],
    ["/app#top", "/app#top"],
  ])("keeps same-origin path %s", (input, out) => {
    expect(safeNext(input)).toBe(out);
  });

  it.each([null, undefined, "", "app", "//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "/%5C%5Cevil.com\\"])(
    "falls back for %s",
    (input) => {
      expect(safeNext(input)).toBe("/app");
    },
  );

  it("uses the provided fallback", () => {
    expect(safeNext("//x", "/")).toBe("/");
  });
});
