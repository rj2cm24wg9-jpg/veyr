// Runs the unit suite from scripts/test-files.txt (one test file per line).
// The list lives in a manifest so adding a test file no longer edits
// package.json's single-line test script — that line was the recurring
// merge conflict behind every rebase in the Devin merge queue.
// Extra CLI args are passed through to node --test, e.g.
//   npm test -- --test-concurrency=1
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const files = readFileSync(join(dir, "test-files.txt"), "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"));
const res = spawnSync(
  process.execPath,
  ["--experimental-strip-types", "--test", ...files, ...process.argv.slice(2)],
  { stdio: "inherit", cwd: join(dir, "..") },
);
process.exit(res.status ?? 1);
