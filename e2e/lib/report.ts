import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Feature } from "../coverage";
import type { AuditRow, CleanupResult } from "./admin";
import { short, type Harness, type StepRecord } from "./harness";

export interface CoverageRow extends Feature {
  steps: { id: string; status: StepRecord["status"] }[];
  status: "pass" | "fail" | "uncovered";
}

export interface Report {
  runId: string;
  baseUrl: string;
  supabaseHost: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  aborted: string | null;
  summary: {
    steps: number;
    stepsPassed: number;
    checks: number;
    checksPassed: number;
    checksFailed: number;
    features: number;
    featuresCovered: number;
    featuresPassing: number;
    auditRowsLeft: number | null;
  };
  failures: { step: string; label: string; expected: unknown; actual: unknown }[];
  steps: StepRecord[];
  coverage: CoverageRow[];
  cleanup: Omit<CleanupResult, "anonIds"> | null;
  audit: AuditRow[] | null;
}

export function coverageMatrix(h: Harness): CoverageRow[] {
  return h.features.map((f) => {
    const steps = h.steps.filter((s) => s.covers.includes(f.id) && s.status !== "skipped").map((s) => ({ id: s.id, status: s.status }));
    const status = !steps.length ? "uncovered" : steps.every((s) => s.status === "pass") ? "pass" : "fail";
    return { ...f, steps, status };
  });
}

export function buildReport(
  h: Harness,
  meta: { baseUrl: string; supabaseHost: string; startedAt: Date; aborted: string | null; cleanup: CleanupResult | null; audit: AuditRow[] | null },
): Report {
  const checks = h.steps.flatMap((s) => s.checks.map((c) => ({ step: s.id, ...c })));
  const coverage = coverageMatrix(h);
  const finished = new Date();
  let cleanup: Report["cleanup"] = null;
  if (meta.cleanup) {
    const { anonIds: _anon, ...rest } = meta.cleanup;
    void _anon;
    cleanup = rest;
  }
  return {
    runId: h.runId,
    baseUrl: meta.baseUrl,
    supabaseHost: meta.supabaseHost,
    startedAt: meta.startedAt.toISOString(),
    finishedAt: finished.toISOString(),
    durationMs: finished.getTime() - meta.startedAt.getTime(),
    aborted: meta.aborted,
    summary: {
      steps: h.steps.length,
      stepsPassed: h.steps.filter((s) => s.status === "pass").length,
      checks: checks.length,
      checksPassed: checks.filter((c) => c.pass).length,
      checksFailed: checks.filter((c) => !c.pass).length,
      features: coverage.length,
      featuresCovered: coverage.filter((c) => c.status !== "uncovered").length,
      featuresPassing: coverage.filter((c) => c.status === "pass").length,
      auditRowsLeft: meta.audit ? meta.audit.reduce((s, r) => s + r.count, 0) : null,
    },
    failures: [
      ...checks.filter((c) => !c.pass).map((c) => ({ step: c.step, label: c.label, expected: c.expected, actual: c.actual })),
      ...h.steps.filter((s) => s.status === "error").map((s) => ({ step: s.id, label: "step error", expected: null, actual: s.error })),
    ],
    steps: h.steps,
    coverage,
    cleanup,
    audit: meta.audit,
  };
}

const cell = (v: unknown) => short(v).replace(/\|/g, "\\|").replace(/\n/g, " ");

export function renderMarkdown(r: Report): string {
  const s = r.summary;
  const out: string[] = [];
  out.push(`# Synthetic E2E run \`${r.runId}\``, "");
  out.push(`- Base URL: ${r.baseUrl} · Supabase: ${r.supabaseHost}`);
  out.push(`- Started ${r.startedAt} · ${(r.durationMs / 1000).toFixed(1)} s`);
  out.push(`- Steps: **${s.stepsPassed}/${s.steps} passed** · Checks: **${s.checksPassed}/${s.checks} passed**, ${s.checksFailed} failed`);
  out.push(`- Coverage: **${s.featuresCovered}/${s.features} features covered**, ${s.featuresPassing} passing, ${s.features - s.featuresCovered} uncovered`);
  out.push(`- Artifact audit: ${s.auditRowsLeft === null ? "not run" : s.auditRowsLeft === 0 ? "**0 rows left**" : `**${s.auditRowsLeft} rows left**`}`);
  if (r.aborted) out.push(`- **Aborted:** ${r.aborted}`);
  out.push("");

  out.push("## Failures", "");
  if (!r.failures.length) out.push("None.", "");
  else {
    out.push("| Step | Check | Expected | Actual |", "|---|---|---|---|");
    for (const f of r.failures) out.push(`| ${f.step} | ${cell(f.label)} | ${cell(f.expected)} | ${cell(f.actual)} |`);
    out.push("");
  }

  out.push("## Steps", "");
  out.push("| Step | Title | Result | Checks | Time |", "|---|---|---|---|---|");
  for (const st of r.steps) {
    const passed = st.checks.filter((c) => c.pass).length;
    out.push(`| ${st.id} | ${cell(st.title)} | ${st.status} | ${passed}/${st.checks.length} | ${(st.ms / 1000).toFixed(1)} s |`);
  }
  out.push("");

  out.push("## Coverage matrix", "");
  out.push("| Area | Feature | Steps | Status |", "|---|---|---|---|");
  for (const c of r.coverage) {
    const mark = c.status === "pass" ? "✅ covered" : c.status === "fail" ? "❌ failing" : "⬜ uncovered";
    out.push(`| ${c.area} | \`${c.id}\` ${cell(c.title).replace(/^"|"$/g, "")} | ${c.steps.map((x) => x.id).join(", ") || "—"} | ${mark} |`);
  }
  out.push("");

  out.push("## Cleanup and artifact audit", "");
  if (r.cleanup) {
    out.push(
      `Purged ${r.cleanup.jolliesPurged.length} Jolly(ies), ${r.cleanup.usersPurged} user(s), ${r.cleanup.evidenceRemoved.length} evidence object(s).` +
        (r.cleanup.errors.length ? ` Errors: ${r.cleanup.errors.join("; ")}` : ""),
      "",
    );
  }
  if (r.audit) {
    out.push("| Table | Rows left |", "|---|---|");
    for (const a of r.audit) out.push(`| ${a.table} | ${a.count} |`);
    out.push("");
  }

  out.push("## Step details", "");
  for (const st of r.steps) {
    out.push(`### ${st.id} — ${st.title} (${st.status}, ${(st.ms / 1000).toFixed(1)} s)`, "");
    out.push(`Covers: ${st.covers.map((c) => `\`${c}\``).join(", ") || "—"}`, "");
    if (st.error) out.push("```", st.error, "```", "");
    if (st.checks.length) {
      out.push("| | Check | Expected | Actual |", "|---|---|---|---|");
      for (const c of st.checks) {
        out.push(`| ${c.pass ? "✓" : "✗"} | ${cell(c.label).replace(/^"|"$/g, "")} | ${cell(c.expected)}${c.tol !== undefined ? ` (±${c.tol})` : ""} | ${cell(c.actual)} |`);
      }
      out.push("");
    }
    for (const shot of st.screenshots) out.push(`![${st.id}](${shot})`, "");
  }
  return out.join("\n");
}

export interface WriteOptions {
  /** Basename of the refreshed copy: `latest` (full suite, default) or e.g. `latest-stress`. */
  latest?: string;
  /** Replaces the report's top-level heading. */
  title?: string;
  /** Markdown appended before the step details (scenario narrative tables). */
  extraMarkdown?: string;
}

/** Writes `<runId>.json/.md` and refreshes `<latest>.json/.md` (the committed copy). */
export function writeReports(dir: string, r: Report, opts: WriteOptions = {}): { json: string; md: string } {
  mkdirSync(dir, { recursive: true });
  const json = path.join(dir, `${r.runId}.json`);
  const md = path.join(dir, `${r.runId}.md`);
  const latest = opts.latest ?? "latest";
  let text = renderMarkdown(r);
  if (opts.title) text = text.replace(/^# .*$/m, `# ${opts.title} \`${r.runId}\``);
  if (opts.extraMarkdown) text = text.replace("## Step details", `${opts.extraMarkdown.trim()}\n\n## Step details`);
  writeFileSync(json, JSON.stringify(r, (_k, v) => (v instanceof Date ? v.toISOString() : v), 2) + "\n");
  writeFileSync(md, text + "\n");
  // An aborted run (e.g. sign-up rate limit) has nothing worth committing: keep the last complete report.
  if (!r.aborted) {
    copyFileSync(json, path.join(dir, `${latest}.json`));
    copyFileSync(md, path.join(dir, `${latest}.md`));
  }
  return { json, md };
}
