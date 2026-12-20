// P03 characterization at f74a89b. The proposed observer mapping lives only in this fixture.
import { readFileSync } from "node:fs";
import { PropertyBinding } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { makeMeshyPlayer, MESHY_PLAYER_URL, poseAdventurer, poseMeshyPlayer, type ModelActor } from "./models.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { FirstPerson } from "./firstPerson.ts";
import { buildRealisticHuman, Poser, poseHuman, type HumanAction } from "./rig.ts";
import { hitWindow } from "./anim/markers.ts";
import { lookToHuman } from "../look.ts";
import { PLAY_ITEMS } from "../data/items.ts";
import { ORES, seamDamage } from "../data/mining.ts";

const look = lookToHuman({ body: 1, skin: 2, hair: 0, hairColor: 0, coat: 1, beard: 0 });
const hitAt = hitWindow("gather.mine").at;
const dur = .7;
const motion = { dur, hitAt, phase: 0, blocking: false, blockT: 0, holding: false, holdT: 0, sprint: false };

for (const aspect of [1180 / 664, 844 / 390, 390 / 844]) {
  test(`pick wind-up, contact, recovery and interruption at aspect ${aspect.toFixed(2)}`, () => {
    const hands = new FirstPerson(look);
    try {
      function sample(action: HumanAction, fraction: number) {
        hands.pose({ ...motion, action, at: dur * fraction }, "pick", 1 / 60, 0, aspect, 0, true, action === "gather");
        // Inspect the actual grip transform without rendering or supplying replacement geometry.
        return hands["right"].position.clone();
      }
      const idle = sample("none", 0);
      const lift = sample("gather", hitAt / 2);
      const contact = sample("gather", hitAt);
      assert.ok(lift.y > idle.y && lift.y > contact.y);
      assert.ok(contact.z < idle.z && contact.x < idle.x);
      assert.ok(sample("gather", 1).distanceTo(idle) < 1e-6);
      sample("gather", .2);
      assert.ok(sample("hurt", .5).y < idle.y);
      assert.deepEqual(sample("none", 0), idle);
    } finally { hands.dispose(); }
  });
}

test("current pick movesets match the overlay family across the crafting catalogue", () => {
  const picks = Object.values(PLAY_ITEMS).filter(d => d.moveset.includes("pick"));
  assert.ok(picks.length > 0);
  for (const d of Object.values(PLAY_ITEMS)) assert.equal(d.moveset.includes("pick"), d.family === "pick", d.id);
  for (const d of picks) {
    assert.ok(seamDamage("copper", d.tier) > 0, d.id);
    assert.equal(seamDamage("gold", d.tier) > 0, d.tier >= ORES.gold.tier, d.id);
  }
});

// Future presentation hint. A pick alone cannot distinguish an ordinary gather from mining.
type Frame = { ac: number; a: HumanAction; at: number; w: string; mine?: boolean };
function observer(f: Frame): HumanAction {
  return f.a === "gather" && f.mine && PLAY_ITEMS[f.w]?.family === "pick" ? "heavy" : f.a;
}

test("only an explicit mining gather selects the proposed observer swing", () => {
  const start: Frame = { ac: 8, a: "gather", at: 0, w: "wpn_stone_pick" };
  const mine = { ...start, mine: true };
  const frames: Frame[] = [start, mine, { ...mine, at: hitAt }, { ...mine, a: "hurt", ac: 9 },
    { ...mine, a: "none", ac: 10 }, { ...mine, w: "wpn_iron_axe", ac: 11 }, { ...mine, ac: 12 }];
  assert.deepEqual(frames.map(observer), ["gather", "heavy", "heavy", "hurt", "none", "gather", "heavy"]);
  assert.equal(mine.a, "gather");
});

test("at contact the procedural peer gather diverges from the local pick swing", () => {
  const rig = buildRealisticHuman(look);
  const poser = new Poser(rig);
  const packet: Frame = { ac: 3, a: "gather", w: "wpn_stone_pick", at: hitAt };
  function arm(action: HumanAction, strikeAt?: number) {
    poseHuman(poser, { t: 0, move: 0, phase: 0, action, at: packet.at, armed: true, block: false, strikeAt }, 1);
    return rig.bones.armR.quaternion.clone();
  }
  const local = arm("heavy", hitAt);
  assert.ok(local.angleTo(arm(packet.a)) > .1);
  assert.ok(local.angleTo(arm(observer({ ...packet, mine: true }), hitAt)) < 1e-5);
});

test("the shipped actor's hand names resolve after GLTFLoader normalization", async (t) => {
  const bytes = readFileSync(new URL("../../../public" + MESHY_PLAYER_URL, import.meta.url));
  const json = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
  // Exercise the actual loader's naming path with just the original node names and hierarchy.
  const nodes = json.nodes.map(({ name, children }: { name?: string; children?: number[] }) => ({ name, children }));
  const gltf = await new GLTFLoader().parseAsync(JSON.stringify({
    asset: { version: "2.0" }, nodes, scenes: json.scenes, scene: json.scene,
  }), "");
  const actor = makeMeshyPlayer({ scene: gltf.scene, clips: new Map() });
  try {
    for (const side of ["Right", "Left"]) {
      const raw = `mixamorig:${side}Hand`;
      const loaded = actor.root.getObjectByName(PropertyBinding.sanitizeNodeName(raw));
      assert.ok(loaded);
      assert.equal(loaded.userData.name, raw);
      const current = side === "Right" ? actor.handR : actor.handL;
      const candidate = current ?? actor.root.getObjectByName(PropertyBinding.sanitizeNodeName(raw));
      assert.equal(candidate, loaded);
      t.diagnostic(side + " hand bound by current actor = " + !!current);
    }
  } finally { actor.dispose(); }
});

test("one generic gather repeats the same actor clip phase in each third", () => {
  for (const [pose, clip] of [[poseAdventurer, "1H_Melee_Attack_Chop"], [poseMeshyPlayer, "Right_Hand_Sword_Slash"]] as const) {
    const samples: number[] = [];
    const actor = { pose(name: string, _dt: number, cursor: number) {
      assert.equal(name, clip);
      samples.push(cursor);
    } } as unknown as ModelActor;
    for (const at of [.1, .1 + 1 / 3, .1 + 2 / 3]) {
      pose(actor, { action: "gather", move: 0, at, armed: true, block: false }, 1 / 60);
    }
    assert.equal(samples.length, 3);
    assert.ok(samples.every(t => Math.abs(t - samples[0]) < 1e-6));
  }
});
