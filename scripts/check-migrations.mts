// Static checks on supabase/migrations that `supabase db push` would otherwise only surface in
// production (PR #19 reused version 700, the push failed, and the fix in #20 was never applied).
//
//   npm run check:migrations                       # names and unique versions
//   BASE_REF=origin/main npm run check:migrations  # also: new migrations sort after the base branch's
//                                                  # and applied migrations are never edited
import { execFileSync } from "node:child_process";
import { migrationFiles } from "../supabase/tests/reference-db.ts";

const DIR = "supabase/migrations";
const NAME = /^(\d{14})_[a-z0-9_]+\.sql$/;

const errors: string[] = [];
const version = (file: string) => file.slice(0, 14);

const files = migrationFiles();
const seen = new Map<string, string>();
for (const file of files) {
  if (!NAME.test(file)) {
    errors.push(`${file}: name must be <14-digit version>_<snake_case>.sql`);
    continue;
  }
  const other = seen.get(version(file));
  if (other) errors.push(`${file}: version ${version(file)} is already used by ${other}`);
  else seen.set(version(file), file);
}

const base = process.env.BASE_REF;
if (base) {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const baseFiles = git("ls-tree", "--name-only", `${base}:${DIR}`).split("\n").filter((f) => NAME.test(f));
  const latest = baseFiles.map(version).sort().at(-1) ?? "";
  const changes = git("diff", "--name-status", "--no-renames", `${base}...HEAD`, "--", DIR).split("\n").filter(Boolean);
  for (const line of changes) {
    const [status, path] = line.split("\t");
    const file = path.slice(DIR.length + 1);
    if (status === "A") {
      if (NAME.test(file) && version(file) <= latest) {
        errors.push(`${file}: version must be newer than ${latest}, the latest on ${base}; rename it with a fresh timestamp`);
      }
    } else if (NAME.test(file)) {
      // Production has already run every migration on the base branch (CI applies them on merge), so an
      // edit would never reach it and would silently drift. Add a new migration instead.
      errors.push(`${file}: changes a migration that ${base} already has (${status}); add a new migration instead`);
    }
  }
}

if (errors.length) {
  for (const e of errors) console.error(`::error file=${DIR}::${e}`);
  process.exit(1);
}
console.log(`${files.length} migrations OK${base ? ` (against ${base})` : ""}.`);
