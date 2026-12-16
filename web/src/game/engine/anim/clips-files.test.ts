// The shipped <model>.clips.json sidecars parse, and the adv_knight one keeps
// today's hit moment (CB-00): the active window widens after it, it never moves it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hitWindow, parseClips, resetClips, setClips } from "./markers.ts";

const knight = JSON.parse(readFileSync(new URL("../../../../public/models/adv_knight.clips.json", import.meta.url), "utf8"));
const archer = JSON.parse(readFileSync(new URL("../../../../public/models/shared_player_archer_a.clips.json", import.meta.url), "utf8"));

test("adv_knight.clips.json parses and keeps today's hit moment", () => {
  const f = parseClips(knight);
  assert.ok(f, "adv_knight.clips.json must parse");
  assert.equal(f.model, "adv_knight");
  for (const k of ["1H_Melee_Attack_Slice_Diagonal", "1H_Melee_Attack_Slice_Horizontal", "1H_Melee_Attack_Stab", "2H_Melee_Attack_Chop", "Running_A", "Walking_A"]) assert.ok(f.clips[k], k);
  resetClips();
  assert.equal(setClips(knight), true);
  const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ~= ${b}`);
  // light1: scrub [0.12, 0.6], hitAt 0.36 -> active[0] 0.336 maps back to 0.36
  const l1 = hitWindow("light1");
  close(l1.at, 0.36); close(l1.from, 0.36); close(l1.to, 0.55);
  const hv = hitWindow("heavy");
  close(hv.at, 0.3); close(hv.from, 0.3); close(hv.to, 0.32 / 0.6);
  const l3 = hitWindow("light3");
  close(l3.at, 0.42); close(l3.from, 0.42); close(l3.to, 0.6);
  resetClips();
});

test("shared_player_archer_a.clips.json parses: the 11 Mixamo clips, markers on the attacks and locomotion", () => {
  const f = parseClips(archer);
  assert.ok(f, "archer clips file must parse");
  assert.equal(f.model, "shared_player_archer_a");
  for (const k of ["Left_Slash", "Right_Hand_Sword_Slash", "Double_Combo_Attack", "Walking", "Running"]) assert.ok(f.clips[k], k);
  assert.deepEqual(f.clips["Double_Combo_Attack"].sfx, [{ at: 0.22, id: "swing" }, { at: 0.55, id: "swing" }]);
  // clips with no combat timing carry no markers yet (idles, deaths, the bow draw)
  for (const k of ["Idle_11", "Idle_6", "Dead", "Fall_Dead_from_Abdominal_Injury", "dying_backwards", "Draw_and_Shoot_from_Back"]) assert.equal(f.clips[k], undefined, k);
});
