import { mkdirSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { Page } from "playwright";
import type { Feature } from "../coverage";

export interface CheckRecord {
  label: string;
  expected: unknown;
  actual: unknown;
  pass: boolean;
  tol?: number;
}

export type StepStatus = "pass" | "fail" | "error" | "skipped";

export interface StepRecord {
  id: string;
  title: string;
  covers: string[];
  status: StepStatus;
  checks: CheckRecord[];
  error?: string;
  startedAt: string;
  ms: number;
  screenshots: string[];
}

export interface StepOptions {
  /** A thrown error here aborts the scenario (later steps depend on it); cleanup still runs. */
  critical?: boolean;
}

/** Raised when a critical step errors: the scenario stops, the `finally` cleanup still runs. */
export class AbortRun extends Error {
  constructor(stepId: string, cause: unknown) {
    super(`critical step ${stepId} failed: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = "AbortRun";
  }
}

function withinTol(actual: unknown, expected: unknown, tol: number): boolean {
  if (typeof actual === "number" && typeof expected === "number") return Math.abs(actual - expected) <= tol;
  if (Array.isArray(actual) && Array.isArray(expected)) {
    return actual.length === expected.length && actual.every((a, i) => withinTol(a, expected[i], tol));
  }
  return isDeepStrictEqual(actual, expected);
}

/**
 * Step/check recorder. Checks never throw: a failed check is recorded with its values and the step
 * continues, so one run reports every discrepancy. Unexpected exceptions end the step (status
 * "error"); in a critical step they abort the scenario. Any failing step screenshots every open page.
 */
export class Harness {
  readonly steps: StepRecord[] = [];
  readonly pages = new Map<string, Page>();
  private current: StepRecord | null = null;
  private readonly featureIds: Set<string>;

  constructor(
    readonly runId: string,
    readonly outDir: string,
    readonly features: readonly Feature[],
  ) {
    this.featureIds = new Set(features.map((f) => f.id));
  }

  async step(id: string, title: string, covers: string[], fn: () => Promise<void>, opts: StepOptions = {}): Promise<boolean> {
    const unknown = covers.filter((c) => !this.featureIds.has(c));
    if (unknown.length) throw new Error(`step ${id} covers undeclared features: ${unknown.join(", ")} (add them to e2e/coverage.ts)`);
    if (this.steps.some((s) => s.id === id)) throw new Error(`duplicate step id ${id}`);
    const rec: StepRecord = { id, title, covers, status: "pass", checks: [], startedAt: new Date().toISOString(), ms: 0, screenshots: [] };
    this.steps.push(rec);
    this.current = rec;
    const t0 = performance.now();
    let thrown: unknown = null;
    try {
      await fn();
    } catch (e) {
      thrown = e;
      rec.status = "error";
      rec.error = e instanceof Error ? (e.stack ?? e.message).split("\n").slice(0, 6).join("\n") : String(e);
    }
    if (rec.status === "pass" && rec.checks.some((c) => !c.pass)) rec.status = "fail";
    rec.ms = Math.round(performance.now() - t0);
    this.current = null;
    if (rec.status !== "pass") await this.screenshot(rec);
    log(rec);
    if (thrown && opts.critical) throw new AbortRun(id, thrown);
    return rec.status === "pass";
  }

  /** Records a step that never ran (the scenario aborted before it). */
  skip(id: string, title: string, covers: string[], reason: string) {
    this.steps.push({ id, title, covers, status: "skipped", checks: [], error: reason, startedAt: new Date().toISOString(), ms: 0, screenshots: [] });
  }

  check(label: string, actual: unknown, expected: unknown, opts: { tol?: number } = {}): boolean {
    if (!this.current) throw new Error(`check "${label}" outside a step`);
    const pass = opts.tol !== undefined ? withinTol(actual, expected, opts.tol) : isDeepStrictEqual(actual, expected);
    this.current.checks.push({ label, expected, actual, pass, ...(opts.tol !== undefined ? { tol: opts.tol } : {}) });
    return pass;
  }

  /** Boolean assertion; `detail` is recorded as the actual value when it fails. */
  ok(label: string, cond: boolean, detail?: unknown): boolean {
    return this.check(label, cond ? true : (detail ?? false), true);
  }

  private async screenshot(rec: StepRecord) {
    mkdirSync(this.outDir, { recursive: true });
    for (const [name, page] of this.pages) {
      if (page.isClosed()) continue;
      const file = path.join(this.outDir, `${rec.id}-${name}.png`);
      try {
        await page.screenshot({ path: file, fullPage: true, timeout: 15_000 });
        rec.screenshots.push(path.relative(path.dirname(this.outDir), file));
      } catch {
        // A crashed page can't be captured; the error text is already recorded.
      }
    }
  }
}

function log(rec: StepRecord) {
  const failed = rec.checks.filter((c) => !c.pass);
  const mark = rec.status === "pass" ? "✓" : rec.status === "fail" ? "✗" : "!";
  console.log(`${mark} ${rec.id} ${rec.title} — ${rec.checks.length - failed.length}/${rec.checks.length} checks, ${rec.ms} ms`);
  for (const c of failed) console.log(`    ✗ ${c.label}: expected ${short(c.expected)}, got ${short(c.actual)}`);
  if (rec.error) console.log(`    ! ${rec.error.split("\n")[0]}`);
}

export function short(v: unknown): string {
  const s = typeof v === "string" ? JSON.stringify(v) : JSON.stringify(v, (_k, x) => (x instanceof Date ? x.toISOString() : x));
  return s === undefined ? String(v) : s.length > 160 ? `${s.slice(0, 157)}…` : s;
}
