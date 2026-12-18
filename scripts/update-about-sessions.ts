import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";

const OUTPUT_PATH = "src/data/about-sessions.json";
const REDACTED = "[redacted]";

type JsonRecord = Record<string, unknown>;
type Usage = {
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
  totalTokens?: number;
  cost?: { total?: number };
};

type MutableUsage = {
  provider: string | null;
  model: string | null;
  calls: number;
  totalTokens: number;
  costUsd: number;
  costCalls: number;
};

export interface PublicModelUsage {
  provider: string | null;
  model: string | null;
  calls: number;
  totalTokens: number;
  costUsd: number | null;
  callsWithCost: number;
}

export type PublicProviderUsage = Omit<PublicModelUsage, "model">;

export interface AboutSessionsArtifact {
  schemaVersion: 1;
  sourceStartedAt: string | null;
  sourceThrough: string | null;
  durationMs: number;
  sessionCount: number;
  subagentCount: number;
  promptCount: number;
  modelCallCount: number;
  totalTokens: number;
  costUsd: number | null;
  callsWithCost: number;
  redactionCount: number;
  providers: PublicProviderUsage[];
  models: PublicModelUsage[];
  prompts: { number: number; session: number; at: string; text: string; redactions: number }[];
}

function asRecord(value: unknown): JsonRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : null;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function timestamp(value: unknown): string | null {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

/** Publish only the typed prompt, not harness reminders or attached runtime content. */
export function sanitizePrompt(input: string): { text: string; redactions: number } {
  let text = input.replace(/\r\n?/g, "\n");
  let redactions = 0;
  const replace = (pattern: RegExp, replacement: string | ((...args: string[]) => string), count = true) => {
    text = text.replace(pattern, (...args) => {
      if (count) redactions += 1;
      return typeof replacement === "string" ? replacement : replacement(...args);
    });
  };

  replace(/<system-reminder\b[^>]*>[\s\S]*?<\/system-reminder>/gi, "", false);
  replace(/<(?:chrome-tab|tool-output|tool-result|command-output|assistant-response)\b[^>]*(?:\/>|>[\s\S]*?<\/(?:chrome-tab|tool-output|tool-result|command-output|assistant-response)>)/gi, "", false);
  replace(/<system-reminder\b[^>]*\/>/gi, "", false);
  replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g, REDACTED);
  replace(/\$\$SEC\d+\$\$/g, REDACTED);
  replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, `Bearer ${REDACTED}`);
  replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/g, REDACTED);
  replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, REDACTED);
  replace(/([?&](?:access_token|api_key|apikey|key|secret|token|password)=)[^&\s]+/gi, `$1${REDACTED}`);
  replace(/(https?:\/\/)[^\s/@:]+:[^\s/@]+@/gi, "$1[redacted]@");

  // Environment syntax is always redacted, including NEXT_PUBLIC values: no .env values are published.
  replace(/^(\s*(?:export\s+)?[A-Z][A-Z0-9_]*\s*=\s*)([^\r\n]*)$/gm, (_match, prefix) => `${prefix}${REDACTED}`);
  replace(
    /\b((?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|password|secret|token)["']?\s*[:=]\s*)("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^\s,"']+)/gi,
    (_match, prefix, value) => {
      const quote = value.startsWith('"') || value.startsWith("'") ? value[0] : "";
      return `${prefix}${quote}${REDACTED}${quote}`;
    },
  );
  replace(/\b(?:[A-Fa-f0-9]{40,}|[A-Za-z0-9_-]{48,}|[A-Za-z0-9+/]*\+[A-Za-z0-9+/=]{40,})\b/g, REDACTED);

  return { text: text.replace(/\n{3,}/g, "\n\n").trim(), redactions };
}

function transcriptFiles(directory: string): { main: string[]; subagents: string[] } {
  const main = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
    .map((entry) => join(directory, entry.name))
    .sort();
  const subagents: string[] = [];
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && entry.name.endsWith(".jsonl")) subagents.push(path);
    }
  };
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) walk(join(directory, entry.name));
  }
  return { main, subagents: subagents.sort() };
}

function addUsage(target: MutableUsage, usage: Usage) {
  target.calls += 1;
  target.totalTokens += finiteNumber(usage.totalTokens) ?? 0;
  const cost = finiteNumber(asRecord(usage.cost)?.total);
  if (cost !== null) {
    target.costUsd += cost;
    target.costCalls += 1;
  }
}

function roundedCost(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function publicUsage(usage: MutableUsage) {
  return {
    provider: usage.provider,
    model: usage.model,
    calls: usage.calls,
    totalTokens: usage.totalTokens,
    costUsd: usage.costCalls > 0 ? roundedCost(usage.costUsd) : null,
    callsWithCost: usage.costCalls,
  };
}

export function buildAboutSessionsArtifact(sessionsDirectory: string): AboutSessionsArtifact {
  if (!existsSync(sessionsDirectory)) {
    throw new Error(`omp session directory not found: ${sessionsDirectory}. Pass --sessions-dir with this project's archive directory.`);
  }
  const files = transcriptFiles(sessionsDirectory);
  const models = new Map<string, MutableUsage>();
  const prompts: { at: string; session: number; sourceFile: string; id: string; text: string; redactions: number }[] = [];
  const mainStarts: { file: string; at: string | null }[] = [];
  let startedAt: string | null = null;
  let sourceThrough: string | null = null;
  let subagentCount = 0;
  let totalCalls = 0;
  let totalTokens = 0;
  let totalCost = 0;
  let totalCostCalls = 0;

  const recordUsage = (providerValue: unknown, modelValue: unknown, usageValue: unknown) => {
    const provider = typeof providerValue === "string" && providerValue ? providerValue : null;
    const model = typeof modelValue === "string" && modelValue ? modelValue : null;
    const usage = asRecord(usageValue) as Usage | null;
    if (!usage) return;
    const key = `${provider ?? ""}\u0000${model ?? ""}`;
    const aggregate = models.get(key) ?? { provider, model, calls: 0, totalTokens: 0, costUsd: 0, costCalls: 0 };
    addUsage(aggregate, usage);
    models.set(key, aggregate);
    totalCalls += 1;
    totalTokens += finiteNumber(usage.totalTokens) ?? 0;
    const cost = finiteNumber(asRecord(usage.cost)?.total);
    if (cost !== null) {
      totalCost += cost;
      totalCostCalls += 1;
    }
  };

  const readTranscript = (file: string, isMain: boolean) => {
    const source = readFileSync(file, "utf8");
    let hasSessionRecord = false;
    for (const line of source.split("\n")) {
      if (!line.trim()) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        continue; // A truncated final JSONL record contains no publishable data.
      }
      const record = asRecord(parsed);
      if (!record) continue;
      const at = timestamp(record.timestamp) ?? timestamp(asRecord(record.message)?.timestamp);
      if (at) {
        if (!startedAt || at < startedAt) startedAt = at;
        if (!sourceThrough || at > sourceThrough) sourceThrough = at;
      }
      if (record.type === "session") {
        hasSessionRecord = true;
        if (isMain) mainStarts.push({ file, at });
        continue;
      }
      const message = asRecord(record.message);
      if (record.type === "model_usage") {
        recordUsage(record.provider, record.model, record.usage);
      } else if (record.type === "message" && message?.role === "assistant") {
        // Usage metadata only. Assistant content is deliberately never read into the artifact.
        recordUsage(message.provider, message.model, message.usage);
      } else if (isMain && record.type === "message" && message?.role === "user") {
        const parts = Array.isArray(message.content) ? message.content : [];
        const promptText = parts
          .flatMap((part) => {
            const content = asRecord(part);
            return content?.type === "text" && typeof content.text === "string" ? [content.text] : [];
          })
          .join("\n");
        if (!promptText.trim()) continue;
        const sanitized = sanitizePrompt(promptText);
        if (!sanitized.text) continue;
        prompts.push({
          at: at ?? "1970-01-01T00:00:00.000Z",
          session: 0,
          sourceFile: file,
          id: typeof record.id === "string" ? record.id : `${prompts.length}`,
          text: sanitized.text,
          redactions: sanitized.redactions,
        });
      }
    }
    return hasSessionRecord;
  };

  for (const file of files.main) readTranscript(file, true);
  for (const file of files.subagents) {
    if (readTranscript(file, false)) subagentCount += 1;
  }

  // Display session numbers follow their recorded start order, not filenames alone.
  mainStarts.sort((a, b) => (a.at ?? "").localeCompare(b.at ?? "") || a.file.localeCompare(b.file));
  const sessionIndexes = new Map(mainStarts.map((entry, index) => [entry.file, index + 1]));
  for (const prompt of prompts) prompt.session = sessionIndexes.get(prompt.sourceFile) ?? 0;
  prompts.sort((a, b) => a.at.localeCompare(b.at) || a.session - b.session || a.id.localeCompare(b.id));
  const modelUsage = [...models.values()]
    .sort((a, b) => (a.provider ?? "").localeCompare(b.provider ?? "") || (a.model ?? "").localeCompare(b.model ?? ""))
    .map(publicUsage);
  const providers = new Map<string, MutableUsage>();
  for (const model of models.values()) {
    const key = model.provider ?? "";
    const provider = providers.get(key) ?? { provider: model.provider, model: null, calls: 0, totalTokens: 0, costUsd: 0, costCalls: 0 };
    provider.calls += model.calls;
    provider.totalTokens += model.totalTokens;
    provider.costUsd += model.costUsd;
    provider.costCalls += model.costCalls;
    providers.set(key, provider);
  }

  return {
    schemaVersion: 1,
    sourceStartedAt: startedAt,
    sourceThrough,
    durationMs: startedAt && sourceThrough ? Math.max(0, Date.parse(sourceThrough) - Date.parse(startedAt)) : 0,
    sessionCount: mainStarts.length,
    subagentCount,
    promptCount: prompts.length,
    modelCallCount: totalCalls,
    totalTokens,
    costUsd: totalCostCalls > 0 ? roundedCost(totalCost) : null,
    callsWithCost: totalCostCalls,
    redactionCount: prompts.reduce((sum, prompt) => sum + prompt.redactions, 0),
    providers: [...providers.values()]
      .sort((a, b) => (a.provider ?? "").localeCompare(b.provider ?? ""))
      .map((provider) => ({
        provider: provider.provider,
        calls: provider.calls,
        totalTokens: provider.totalTokens,
        costUsd: provider.costCalls > 0 ? roundedCost(provider.costUsd) : null,
        callsWithCost: provider.costCalls,
      })),
    models: modelUsage,
    prompts: prompts.map((prompt, index) => ({
      number: index + 1,
      session: prompt.session,
      at: prompt.at,
      text: prompt.text,
      redactions: prompt.redactions,
    })),
  };
}

export function serializeAboutSessionsArtifact(artifact: AboutSessionsArtifact): string {
  return JSON.stringify(artifact, null, 2) + "\n";
}

export function writeAboutSessionsArtifact(sessionsDirectory: string, outputFile: string, check = false): boolean {
  const next = serializeAboutSessionsArtifact(buildAboutSessionsArtifact(sessionsDirectory));
  const previous = existsSync(outputFile) ? readFileSync(outputFile, "utf8") : null;
  const changed = previous !== next;
  if (check) {
    if (changed) throw new Error(`${outputFile} is out of date. Run npm run about:sessions and review the diff.`);
    return false;
  }
  if (changed) {
    mkdirSync(dirname(outputFile), { recursive: true });
    writeFileSync(outputFile, next);
  }
  return changed;
}

export function defaultProjectRoot(cwd = process.cwd()): string {
  const commonDir = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
    cwd,
    encoding: "utf8",
  }).trim();
  return basename(commonDir) === ".git" ? dirname(commonDir) : resolve(commonDir, "..");
}

export function defaultSessionsDirectory(projectRoot: string, home = homedir()): string {
  const projectRelative = relative(home, projectRoot).split(sep).join("-");
  return join(home, ".omp", "agent", "sessions", `-${projectRelative}`);
}

function cli(args: string[]) {
  let sessionsDirectory: string | undefined;
  let outputFile: string | undefined;
  let check = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--check") check = true;
    else if (arg === "--sessions-dir") sessionsDirectory = resolve(args[++index] ?? "");
    else if (arg === "--output") outputFile = resolve(args[++index] ?? "");
    else if (arg === "--help") {
      console.log("Usage: npm run about:sessions -- [--check] [--sessions-dir PATH] [--output PATH]");
      return;
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  const root = defaultProjectRoot();
  const changed = writeAboutSessionsArtifact(
    sessionsDirectory ?? defaultSessionsDirectory(root),
    outputFile ?? resolve(process.cwd(), OUTPUT_PATH),
    check,
  );
  console.log(`${check ? "Verified" : changed ? "Updated" : "Already current"}: ${outputFile ?? OUTPUT_PATH}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    cli(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
