import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { parseCsv } from "./check-assets.mjs";
import { replacementBeds, replacementTakes, withheldAudioFiles } from "../src/audio/delivery.ts";

const dist = new URL("../dist/", import.meta.url);
assert.ok(existsSync(new URL("index.html", dist)), "Run npm run build first");
const built = (file) => existsSync(new URL(file.replace(/^\//, ""), dist));
const register = new URL("../../Docs/art/ASSET_REGISTER.csv", import.meta.url);
const rows = parseCsv(readFileSync(register, "utf8"));
const generated = rows
  .filter(({ path, licence }) => path.startsWith("audio/") && licence.startsWith("ElevenLabs"))
  .map(({ path }) => path);

for (const dir of ["sfx", "amb", "music"]) {
  const files = generated.filter((file) => file.startsWith(`audio/${dir}/`));
  const remaining = files.filter(built);
  console.log(`${dir}: ${files.length - remaining.length} excluded; ${remaining.length} remaining`);
  for (const file of remaining.sort()) console.log(`  ${file}`);
  assert.deepEqual(remaining, [], `Uncleared ${dir} left in the production build`);
}

for (const file of withheldAudioFiles) assert.ok(!built(file), `Unexpected build delivery: ${file}`);
for (const stem of [...Object.values(replacementBeds), ...Object.values(replacementTakes)]) {
  for (const ext of ["opus", "m4a"]) assert.ok(built(`${stem}.${ext}`), `Missing replacement: ${stem}.${ext}`);
}

// Also catch an excluded recording copied to a different name by the build.
assert.equal(generated.length, 122, "Review the retired catalogue when its size changes");
const digest = url => createHash("sha256").update(readFileSync(url)).digest("hex");
const retired = new Set(generated.map(path => digest(new URL("../public/" + path, import.meta.url))));
const licences = new Map(rows.map(row => [row.path, row.licence]));
let reviewed = 0;
for (const file of readdirSync(dist, { recursive: true })) {
  if (!/\.(opus|m4a|wav|mp3|ogg|flac|aac|webm)$/i.test(file)) continue;
  const path = file.replaceAll("\\", "/");
  assert.ok(!retired.has(digest(new URL(path, dist))), "Retired recording copied to " + path);
  assert.ok(["CC0-1.0", "CC-BY-3.0", "CC-BY-4.0"].includes(licences.get(path)), "Review rights for " + path);
  reviewed++;
}
console.log("audio: %d production files checked against register and retired bytes", reviewed);
