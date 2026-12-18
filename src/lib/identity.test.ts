import { describe, expect, it } from "vitest";
import { identityName } from "./identity";

describe("identityName", () => {
  it("preserves display-name capitalization and inner spaces", () => {
    expect(identityName({ displayName: "  Dario A.  ", username: "dario" })).toBe("Dario A.");
  });

  it("does not expose blank names and falls back safely", () => {
    expect(identityName({ displayName: " \t ", username: "dario" })).toBe("dario");
    expect(identityName({ displayName: null, username: " " })).toBe("Unknown");
    expect(identityName({}, "someone")).toBe("someone");
  });
});
