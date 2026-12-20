import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { parseCsv } from "./check-assets.mjs";
import { replacementBeds, replacementTakes, withheldAudioFiles } from "../src/audio/delivery.ts";

const dist = new URL("../dist/", import.meta.url);
assert.ok(existsSync(new URL("index.html", dist)), "Run npm run build first");
const built = (file) => existsSync(new URL(file.replace(/^\//, ""), dist));
const register = new URL("../../Docs/art/ASSET_REGISTER.csv", import.meta.url);
const generated = parseCsv(readFileSync(register, "utf8"))
  .filter(({ path, licence }) => path.startsWith("audio/") && licence.startsWith("ElevenLabs"))
  .map(({ path }) => path);

for (const dir of ["sfx", "amb", "music"]) {
  const files = generated.filter((file) => file.startsWith(`audio/${dir}/`));
  const remaining = files.filter(built);
  console.log(`${dir}: ${files.length - remaining.length} excluded; ${remaining.length} remaining`);
  for (const file of remaining.sort()) console.log(`  ${file}`);
  if (dir !== "music") assert.deepEqual(remaining, [], `Uncleared ${dir} left in the production build`);
}

for (const file of withheldAudioFiles) assert.ok(!built(file), `Unexpected build delivery: ${file}`);
for (const stem of [...Object.values(replacementBeds), ...Object.values(replacementTakes)]) {
  for (const ext of ["opus", "m4a"]) assert.ok(built(`${stem}.${ext}`), `Missing replacement: ${stem}.${ext}`);
}
