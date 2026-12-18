#!/usr/bin/env node
// Renders every ```mermaid block in the given markdown files (default: README, PLAN, PRD, docs/) with the
// GitHub-compatible Mermaid 11 package in headless Chromium and fails on any parse/render error. Keep the
// devDependency on that major: newer parsers accept sequence-diagram syntax that GitHub still rejects.
// Usage: node scripts/check-mermaid.mjs [files...]
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["README.md", "PLAN.md", "PRD.md", ...readdirSync("docs").filter((f) => f.endsWith(".md")).map((f) => `docs/${f}`)];

const blocks = files.flatMap((file) =>
  [...readFileSync(file, "utf8").matchAll(/```mermaid\r?\n([\s\S]*?)```/g)].map((m, i) => ({ file, index: i + 1, code: m[1] })),
);

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<html><body></body></html>");
await page.addScriptTag({ path: require.resolve("mermaid/dist/mermaid.min.js") });
const results = await page.evaluate(async (items) => {
  mermaid.initialize({ startOnLoad: false });
  const out = [];
  for (const [n, b] of items.entries()) {
    try {
      await mermaid.render(`m${n}`, b.code);
      out.push({ ...b, ok: true });
    } catch (e) {
      out.push({ ...b, ok: false, error: String(e?.message ?? e).split("\n").slice(0, 4).join(" ") });
    }
  }
  return out;
}, blocks);
await browser.close();

for (const r of results) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.file} #${r.index}${r.ok ? "" : ` — ${r.error}`}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} mermaid diagrams render`);
process.exit(failed ? 1 : 0);
