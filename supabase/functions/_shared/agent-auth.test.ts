import { describe, expect, it } from "vitest";
import { AGENT_KEY_RE, bearerAgentKey, describeRpcError, hashAgentKey } from "./agent-auth.ts";

const KEY = `jm_${"ab12".repeat(16)}`;

describe("bearerAgentKey", () => {
  it("extracts a well-formed key, case-insensitively and trimmed", () => {
    expect(bearerAgentKey(`Bearer ${KEY}`)).toBe(KEY);
    expect(bearerAgentKey(`bearer   ${KEY}  `)).toBe(KEY);
    expect(bearerAgentKey(`BEARER ${KEY}`)).toBe(KEY);
  });

  it("returns null for missing, non-bearer or malformed keys", () => {
    expect(bearerAgentKey(null)).toBeNull();
    expect(bearerAgentKey("")).toBeNull();
    expect(bearerAgentKey(KEY)).toBeNull();
    expect(bearerAgentKey(`Basic ${KEY}`)).toBeNull();
    expect(bearerAgentKey("Bearer eyJhbGciOiJIUzI1NiJ9.e30.x")).toBeNull();
    expect(bearerAgentKey(`Bearer ${KEY.toUpperCase()}`)).toBeNull();
    expect(bearerAgentKey(`Bearer ${KEY}0`)).toBeNull();
    expect(bearerAgentKey(`Bearer ${KEY} extra`)).toBeNull();
  });

  it("AGENT_KEY_RE is anchored", () => {
    expect(AGENT_KEY_RE.test(`x${KEY}`)).toBe(false);
  });
});

describe("hashAgentKey", () => {
  it("is the lowercase sha256 hex of the key text", async () => {
    // printf %s "jm_000…0" | shasum -a 256
    expect(await hashAgentKey(`jm_${"0".repeat(64)}`)).toBe(
      "75846c6d3d018dac95bcc674dc6712c1ede16dca67364285cfaead8410c0b937",
    );
  });
});

describe("describeRpcError", () => {
  it("passes JMxxx errors through", () => {
    expect(describeRpcError({ code: "JM403", message: "you cannot resolve this market" })).toBe(
      "JM403: you cannot resolve this market",
    );
  });

  it("hides everything else", () => {
    expect(describeRpcError(null)).toBe("JM500: internal error");
    expect(describeRpcError({ message: "boom" })).toBe("JM500: internal error");
    expect(describeRpcError({ code: "23505", message: "duplicate key value" })).toBe("JM500: internal error");
    expect(describeRpcError({ code: "JM4031", message: "x" })).toBe("JM500: internal error");
  });
});
