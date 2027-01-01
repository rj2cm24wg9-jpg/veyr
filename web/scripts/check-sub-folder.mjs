// A build for a sub-folder (GitHub Pages) must name none of its own files from the site's root, or they are not found there.
//   node scripts/check-sub-folder.mjs <dist> /veyr/
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [dist, base] = process.argv.slice(2);
if (!dist || !/^\/.+\/$/.test(base ?? "")) throw new Error("usage: check-sub-folder.mjs <dist> /folder/");
const folders = readdirSync(dist, { withFileTypes: true }).map((e) => e.name.replaceAll(".", "\\."));
const rooted = new RegExp(`(?:["'\`]|url\\()/(?:${folders.join("|")})(?![\\w-])[^"'\`)]{0,60}`, "g");
// diag/install.ts looks for its own script by this part of its address, wherever the game is
const known = new Set(['"/assets/']);
const files = readdirSync(dist, { recursive: true }).filter((f) => /\.(js|css|html|webmanifest)$/.test(f));
const bad = files.flatMap((f) => (readFileSync(join(dist, f), "utf8").match(rooted) ?? []).filter((m) => !known.has(m)).map((m) => `${f}: ${m}`));
if (!readFileSync(join(dist, "sw.js"), "utf8").includes(`const ROOT = ${JSON.stringify(base)};`)) bad.push(`sw.js: does not serve ${base}`);
if (bad.length) {
  console.error(`FAIL ${bad.length} file names start at the site's root, not at ${base}\n${bad.slice(0, 20).join("\n")}`);
  process.exit(1);
}
console.log(`ok   ${files.length} files name theirs under ${base}`);
