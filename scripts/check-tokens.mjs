#!/usr/bin/env node
// Fails when a raw color, radius, shadow, type size or length shows up outside src/app/tokens.css.
// Tailwind's default color, radius, shadow and text scales are reset in tokens.css, so their class
// names silently generate nothing; this catches them too. Run: npm run check:tokens
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const TOKENS = "src/app/tokens.css";
// Hex mirrors for renderers that can't read CSS variables; verified against tokens.css below.
const MIRROR = "src/lib/brand-colors.ts";
// Generated-image routes render through satori (no CSS), so they take inline px styles and BRAND_HEX colors.
const SKIP = new Set([TOKENS, MIRROR, "src/lib/database.types.ts", "src/app/invite/[code]/opengraph-image.tsx"]);

const B = String.raw`(?<=^|[\s"'\x60:{(])`; // class-name start: after whitespace, a quote, a variant colon or a brace
const E = String.raw`(?=$|[\s"'\x60})])`;
const PALETTE = "white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|pine|cranberry";
const VISUAL_ARBITRARY = "rounded|shadow|text|bg|border|ring|outline|fill|stroke|decoration|accent|from|to|via|divide|blur|drop-shadow|font|tracking|leading";

const RULES = [
  { re: /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g, why: "raw hex color" },
  { re: /\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/g, why: "raw color function" },
  { re: new RegExp(`${B}(?:[\\w-]+:)*(?:${VISUAL_ARBITRARY})-\\[[^\\]]+\\]`, "g"), why: "arbitrary visual value (use a token)" },
  { re: new RegExp(`${B}(?:[\\w-]+:)*-?[a-z][\\w-]*-\\[[^\\]]*\\d(?:px|rem|em)\\b[^\\]]*\\]`, "g"), why: "arbitrary length (use the spacing scale, or ch/lh/%/fr)" },
  { re: new RegExp(`${B}(?:[\\w-]+:)*text-(?:xs|sm|base|lg|[2-9]?xl)${E}`, "g"), why: "Tailwind text size (use text-display-1…caption)" },
  { re: new RegExp(`${B}(?:[\\w-]+:)*rounded(?:-(?:[trblse]{1,2}-)?(?:xs|sm|md|lg|[2-4]?xl))?${E}`, "g"), why: "Tailwind radius (use rounded-chip/control/card/full)" },
  { re: new RegExp(`${B}(?:[\\w-]+:)*shadow(?:-(?:2xs|xs|sm|md|lg|[2]?xl|inner))?${E}`, "g"), why: "Tailwind shadow (cards are flat; floating layers use shadow-pop)" },
  { re: new RegExp(`${B}(?:[\\w-]+:)*(?:bg|text|border|ring|fill|stroke|outline|decoration|accent|divide|from|to|via|caret|placeholder|on)-(?:${PALETTE})(?:-\\d+|-soft)?(?:\\/\\d+)?${E}`, "g"), why: "color outside the token set" },
  { re: /var\(--(?:pine|cranberry|on-pine|on-cranberry)(?:-soft)?\)/g, why: "retired color token" },
  // Inline colors are caught by the hex/function rules; var(--token) is fine.
  { re: /style=\{\{[^}]*\b(?:fontSize|borderRadius|boxShadow|fontVariationSettings)\s*:/g, why: "visual inline style (use a token class)" },
];

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (/\.(tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) yield path;
  }
}

const problems = [];
for (const abs of files(join(ROOT, "src"))) {
  const file = relative(ROOT, abs);
  if (SKIP.has(file)) continue;
  readFileSync(abs, "utf8")
    .split("\n")
    .forEach((line, i) => {
      const t = line.trim();
      if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
      for (const { re, why } of RULES) {
        for (const m of line.matchAll(re)) problems.push(`${file}:${i + 1}: ${why}: ${m[0].trim()}`);
      }
    });
}

// The mirror must match tokens.css exactly, mode by mode.
const css = readFileSync(join(ROOT, TOKENS), "utf8");
const darkStart = css.indexOf("@media (prefers-color-scheme: dark)");
const read = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]+);/g)].map((m) => [m[1], m[2].toLowerCase()]));
const declared = { light: read(css.slice(0, darkStart)), dark: { ...read(css.slice(0, darkStart)), ...read(css.slice(darkStart, css.indexOf("}\n}", darkStart))) } };
const mirror = readFileSync(join(ROOT, MIRROR), "utf8");
for (const mode of ["light", "dark"]) {
  const body = mirror.match(new RegExp(`${mode}:\\s*\\{([^}]*)\\}`))?.[1] ?? "";
  for (const [, name, hex] of body.matchAll(/"(--[\w-]+)":\s*"(#[0-9a-fA-F]+)"/g)) {
    if (declared[mode][name] !== hex.toLowerCase()) problems.push(`${MIRROR}: ${mode} ${name} is ${hex}, tokens.css says ${declared[mode][name] ?? "nothing"}`);
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} raw value(s) outside ${TOKENS}.`);
  process.exit(1);
}
console.log(`check:tokens: no raw values outside ${TOKENS}.`);
