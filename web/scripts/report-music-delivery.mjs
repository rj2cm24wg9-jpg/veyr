import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { parseCsv } from "./check-assets.mjs";
import { CUES, TRACKS, validateManifest } from "../src/audio/manifest.ts";

const dist = new URL("../dist/", import.meta.url);
assert.ok(existsSync(new URL("index.html", dist)), "Run npm run build first");
const register = parseCsv(readFileSync(new URL("../../Docs/art/ASSET_REGISTER.csv", import.meta.url), "utf8"));
const legacy = register.filter(({ path, licence }) => path.startsWith("audio/music/") && licence.startsWith("ElevenLabs"));
const remaining = legacy.filter(({ path }) => existsSync(new URL(path, dist)));
assert.equal(legacy.length, 8, "Check all four legacy tracks in both formats");
assert.deepEqual(remaining.map(({ path }) => path), []);
console.log(`music: ${legacy.length} ElevenLabs files excluded; ${remaining.length} remaining`);

assert.deepEqual(validateManifest(), []);
const active = new Set(CUES.flatMap(({ playlist }) => playlist.flatMap((id) => TRACKS[id].files.map(({ src }) => src.slice(1)))));
for (const path of active) {
  const entry = register.find((row) => row.path === path);
  assert.match(entry?.licence ?? "", /^CC(?:0|[- ]BY-)/, path);
  assert.ok(statSync(new URL(path, dist)).size > 0, path);
}
console.log(`music: ${active.size} routed CC0/CC-BY encodings present`);
