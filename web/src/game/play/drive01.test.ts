// DRIVE-01: the Gobkit bodies taken from the owner's Drive asset library ship as KTX2, keep their rig and clips,
// are in the asset register as CC0, and are worn by the foes they were picked for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const at = (p: string) => new URL(p, import.meta.url);
const MOBS = readFileSync(at("./mobs.ts"), "utf8");
const GOBKIT = readFileSync(at("./gobkit.ts"), "utf8");
const REGISTER = readFileSync(at("../../../../Docs/art/ASSET_REGISTER.csv"), "utf8");

const urls = [...GOBKIT.matchAll(/^\s+\w+: "(\/models\/shared_mob_\w+\.glb)",$/gm)].map((m) => m[1]).slice(9);

function gltf(path: string) {
  const b = readFileSync(at(`../../../public${path}`));
  const n = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + n).toString("utf8"));
}

test("eleven Drive bodies are listed after the nine original Gobkit bodies", () => {
  assert.equal(urls.length, 11);
});

for (const url of urls) {
  test(`${url} is a KTX2, rigged, clip-animated Gobkit body registered CC0`, () => {
    const j = gltf(url);
    assert.deepEqual(j.images.map((i: { mimeType: string }) => i.mimeType), ["image/ktx2"]);
    assert.equal(j.skins.length, 1);
    const clips = j.animations.map((a: { name: string }) => a.name.toLowerCase());
    for (const c of ["idle", "attack"]) assert.ok(clips.includes(c), `${url} has no ${c} clip`);
    const row = REGISTER.split("\n").find((l) => l.startsWith(`models${url.slice("/models".length)},`));
    assert.ok(row, `${url} has no register row`);
    assert.match(row!, /,CC0-1\.0,Gobkit,/);
  });
}

test("the foes wear them as extra looks beside their first body", () => {
  assert.match(MOBS, /goblin: \{ urls: \[GOB\.minion, GOB_MORE\.minionB, GOB_MORE\.minionC, GOB_MORE\.minionD\], gob: true/);
  assert.match(MOBS, /redcap: \{ urls: \[GOB\.orc, GOB_MORE\.legionary, GOB_MORE\.ironguard, GOB_MORE\.chainbrute\], gob: true/);
  assert.match(MOBS, /keep_knight: \{ urls: \[GOB\.knight, GOB_MORE\.grunt, GOB_MORE\.halberdier, GOB_MORE\.shieldwall, GOB_MORE\.juggernaut\], gob: true/);
  assert.doesNotMatch(MOBS, /bandit: \{ urls: \[[^\]]*GOB/); // the bandits have their own bodies now (engine/beasts.ts)
});
