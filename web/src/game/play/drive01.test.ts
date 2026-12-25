// DRIVE-01: the Gobkit bodies taken from the owner's Drive asset library ship as KTX2, keep their rig and clips,
// are in the asset register as CC0. The foes they were picked for wear sculpts of their own since FIGURES-01 (goblins two,
// redcaps one, the knights of the Keep two); how those move is held in engine/beasts.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIGURES } from "../engine/beasts.ts";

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

// FIGURES-01: goblins, redcaps and the knights of the Keep have sculpted bodies of their own now; the Gobkit ones are not on them.
test("the foes that wore them have sculpted looks of their own, shared out among them", () => {
  for (const [kind, looks] of [["goblin", ["goblin_a", "goblin_shaman_a"]], ["redcap", ["redcap_a"]], ["keep_knight", ["keep_knight_a", "keep_knight_b"]]] as const) {
    assert.match(MOBS, new RegExp(`\\n  ${kind}: \\{ urls: FIGURES\\.${kind}, `), kind);
    assert.deepEqual(FIGURES[kind], looks.map((n) => `/models/shared_mob_${n}.glb`));
    for (const url of FIGURES[kind]) assert.equal(gltf(url).skins.length, 1, url);
  }
  assert.match(MOBS, /urls\[this\.id % worn\.urls\.length\]/); // a kind with several looks shares them out
  assert.doesNotMatch(MOBS, /bandit: \{ urls: \[[^\]]*GOB/); // the bandits have their own bodies now (engine/beasts.ts)
});
