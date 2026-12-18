import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildAboutSessionsArtifact,
  sanitizePrompt,
  serializeAboutSessionsArtifact,
  writeAboutSessionsArtifact,
} from "../../scripts/update-about-sessions";

const temporaryDirectories: string[] = [];

function fixtureDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "jolly-omp-sessions-"));
  temporaryDirectories.push(directory);
  return directory;
}

function writeTranscript(path: string, records: unknown[]) {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, records.map((record) => JSON.stringify(record)).join("\n") + "\n");
}

function session(at: string) {
  return { type: "session", id: "session", timestamp: at, cwd: "/repo" };
}

function user(id: string, at: string, text: string) {
  return { type: "message", id, timestamp: at, message: { role: "user", timestamp: at, content: [{ type: "text", text }] } };
}

function assistant(at: string, text: string, cost: number) {
  return {
    type: "message",
    id: `assistant-${at}`,
    timestamp: at,
    message: {
      role: "assistant",
      timestamp: at,
      provider: "example-provider",
      model: "example-model",
      content: [{ type: "text", text }],
      usage: { totalTokens: 100, cost: { total: cost } },
    },
  };
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("sanitizePrompt", () => {
  it("removes harness content and conservatively redacts credentials and env values", () => {
    const result = sanitizePrompt(`Build this.\n<system-reminder>private runtime context</system-reminder>\nRESEND_API_KEY="not-for-publication"\nNEXT_PUBLIC_SITE_URL=http://localhost:3000\ntoken: abcdefghijklmnopqrstuvwxyz\nConfiguration: {"client_secret": "two words"}\npassword: "correct horse battery staple"\nghp_abcdefghijklmnopqrstuvwxyz123456\nBearer abcdefghijklmnopqrstuvwxyz\n$$SEC7$$\nKeep the explanation.`);

    expect(result.text).toContain("Build this.");
    expect(result.text).toContain("Keep the explanation.");
    expect(result.text).toContain("RESEND_API_KEY=[redacted]");
    expect(result.text).not.toContain("not-for-publication");
    expect(result.text).not.toContain("localhost:3000");
    expect(result.text).toContain('"client_secret": "[redacted]"');
    expect(result.text).toContain('password: "[redacted]"');
    expect(result.text).not.toContain("two words");
    expect(result.text).not.toContain("correct horse battery staple");
    expect(result.text).not.toContain("abcdefghijklmnopqrstuvwxyz");
    expect(result.text).not.toContain("system-reminder");
    expect(result.text).not.toContain("SEC7");
    expect(result.redactions).toBeGreaterThanOrEqual(6);
  });
});

describe("about session artifact", () => {
  it("publishes only primary prompts and deterministic aggregate metadata", () => {
    const directory = fixtureDirectory();
    const first = join(directory, "2026-01-01_session-a.jsonl");
    const second = join(directory, "2026-01-02_session-b.jsonl");
    writeTranscript(first, [
      session("2026-01-01T00:00:00.000Z"),
      { type: "title", title: "Assistant-generated title must stay private" },
      user("b", "2026-01-01T00:02:00.000Z", "Second prompt chronologically\nSECRET=value"),
      assistant("2026-01-01T00:03:00.000Z", "Private assistant response", 1.25),
      { type: "message", message: { role: "toolResult", content: [{ type: "text", text: "Private tool output" }] } },
      user("a", "2026-01-01T00:01:00.000Z", "First prompt chronologically"),
      {
        type: "model_usage",
        timestamp: "2026-01-01T00:04:00.000Z",
        provider: "utility-provider",
        model: "utility-model",
        usage: { totalTokens: 20, cost: { total: 0.05 } },
      },
    ]);
    writeTranscript(second, [session("2026-01-02T00:00:00.000Z"), user("c", "2026-01-02T00:01:00.000Z", "Third prompt")]);
    writeTranscript(join(directory, "2026-01-01_session-a", "Worker.jsonl"), [
      session("2026-01-01T00:01:30.000Z"),
      user("subagent", "2026-01-01T00:01:35.000Z", "A subagent task is not a user prompt"),
      assistant("2026-01-01T00:05:00.000Z", "Private subagent response", 0.25),
    ]);

    const artifact = buildAboutSessionsArtifact(directory);
    const serialized = serializeAboutSessionsArtifact(artifact);

    expect(artifact.sessionCount).toBe(2);
    expect(artifact.subagentCount).toBe(1);
    expect(artifact.promptCount).toBe(3);
    expect(artifact.modelCallCount).toBe(3);
    expect(artifact.totalTokens).toBe(220);
    expect(artifact.costUsd).toBe(1.55);
    expect(artifact.durationMs).toBe(86_460_000);
    expect(artifact.prompts.map((prompt) => prompt.text)).toEqual([
      "First prompt chronologically",
      "Second prompt chronologically\nSECRET=[redacted]",
      "Third prompt",
    ]);
    expect(artifact.models.map((model) => [model.provider, model.model, model.calls, model.costUsd])).toEqual([
      ["example-provider", "example-model", 2, 1.5],
      ["utility-provider", "utility-model", 1, 0.05],
    ]);
    expect(serialized).not.toContain("Private assistant response");
    expect(serialized).not.toContain("Private subagent response");
    expect(serialized).not.toContain("Private tool output");
    expect(serialized).not.toContain("subagent task");
    expect(serialized).not.toContain("Assistant-generated title");
    expect(serialized).not.toContain("SECRET=value");
    expect(serializeAboutSessionsArtifact(buildAboutSessionsArtifact(directory))).toBe(serialized);
  });

  it("writes idempotently and checks regeneration without changing the artifact", () => {
    const directory = fixtureDirectory();
    writeTranscript(join(directory, "session.jsonl"), [
      session("2026-01-01T00:00:00.000Z"),
      user("a", "2026-01-01T00:00:01.000Z", "A prompt"),
    ]);
    const output = join(directory, "artifact.json");

    expect(writeAboutSessionsArtifact(directory, output)).toBe(true);
    const first = readFileSync(output, "utf8");
    expect(writeAboutSessionsArtifact(directory, output)).toBe(false);
    expect(writeAboutSessionsArtifact(directory, output, true)).toBe(false);
    expect(readFileSync(output, "utf8")).toBe(first);

    writeTranscript(join(directory, "session.jsonl"), [
      session("2026-01-01T00:00:00.000Z"),
      user("a", "2026-01-01T00:00:01.000Z", "A changed prompt"),
    ]);
    expect(() => writeAboutSessionsArtifact(directory, output, true)).toThrow("out of date");
  });
});
