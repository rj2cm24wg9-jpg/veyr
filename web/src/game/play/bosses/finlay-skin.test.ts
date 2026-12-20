import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const asset = "keep_boss_finlay_meshy.glb";
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Finlay's skin is a compressed, animated boss body with a right-hand weapon socket", () => {
  const bytes = readFileSync(new URL(`../../../../public/models/${asset}`, import.meta.url));
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"));
  assert.ok(bytes.length >= 700_000 && bytes.length <= 1_200_000);
  assert.deepEqual(gltf.extensionsUsed.sort(), ["EXT_meshopt_compression", "KHR_texture_basisu"]);
  const joints = gltf.skins[0].joints.map((i: number) => gltf.nodes[i].name);
  assert.ok(joints.includes("handslot.r") && joints.includes("head"));
  const clips = new Set(gltf.animations.map((a: { name: string }) => a.name));
  for (const clip of ["Idle", "Walking_A", "Running_A", "1H_Melee_Attack_Slice_Diagonal", "1H_Melee_Attack_Slice_Horizontal", "1H_Melee_Attack_Stab", "2H_Melee_Attack_Chop", "Blocking", "Dodge_Forward", "Spellcast_Shoot", "Hit_A", "Death_A"]) {
    assert.ok(clips.has(clip), clip);
  }
});

test("the shared duel's other boss factories do not select Finlay's body", () => {
  const finlay = read("./finlay.ts");
  assert.ok(finlay.includes(`/models/${asset}`));
  assert.ok(finlay.includes("if (lowTier()) wearKnight();"));
  for (const [file, original] of [["graveking.ts", "skeleton_warrior.glb"], ["stevie.ts", "shared_boss_stevie_a.glb"]]) {
    const source = read(`./${file}`);
    assert.ok(source.includes(original));
    assert.doesNotMatch(source, /keep_boss_finlay_meshy|createFinlay/);
  }
});
