import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jobOf, stationJob, stationYaw, workPeak } from "./peerwork.ts";
import { BlowWatch } from "./peerblow.ts";
import { ITEMS } from "../data/items.ts";
import { STATIONS, ZONES } from "../data/zones.ts";
import { NODE_DEFS } from "../data/world.ts";
import { chopSeconds } from "../rules.ts";
import { REVIVE } from "../systems/net/events.ts";

const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
const sword = ITEMS.wpn_iron_sword;
const pick = ITEMS.wpn_iron_pick;
const sent = (s: number) => Math.round(s * 100) / 100;
const field = (dur: number, held = sword) => jobOf("gather", sent(dur), held, "over", 0, 0);

test("each axe's stroke is known by its length, and the axe is drawn", () => {
  const bag = (def: string) => [{ uid: "a", def, count: 1, equipped: false }] as Parameters<typeof chopSeconds>[0];
  assert.deepEqual(field(chopSeconds([])), { work: "chop", tool: "wpn_stone_hatchet" });
  for (const def of ["wpn_stone_hatchet", "wpn_iron_axe", "wpn_graveiron_axe"]) assert.deepEqual(field(chopSeconds(bag(def))), { work: "chop", tool: def });
  assert.equal(field(1.2, ITEMS.wpn_iron_axe)!.tool, undefined, "an axe already in hand stays there");
});

test("foraging, dressing and reviving are done with bare hands, at every rank of the forager's mark", () => {
  for (const mark of [0, 0.15, 0.3, 0.45]) assert.deepEqual(field(0.62 * (1 - mark)), { work: "forage", tool: null });
  for (const s of [1.1, REVIVE.channelS + 0.3, REVIVE.arenaChannelS + 0.3]) assert.deepEqual(field(s), { work: "tend", tool: null });
  assert.ok(game.includes("0.62 * (1 - marks.forage)") && game.includes('startAction("gather", 1.1,'), "Game.ts still uses these lengths");
});

test("rock is worked with a pick, held or not", () => {
  assert.deepEqual(field(0.7, pick), { work: "mine", tool: undefined });
  assert.deepEqual(field(0.62, pick), { work: "mine", tool: undefined });
  const at = (kind: string) => {
    const d = NODE_DEFS.find((n) => n.kind === kind && n.x !== undefined)!;
    return jobOf("gather", 0.62, sword, d.zone, ZONES[d.zone].ox + d.x! + 1, d.z!);
  };
  for (const kind of ["coal", "iron"]) assert.deepEqual(at(kind), { work: "mine", tool: "wpn_stone_pick" }, kind);
  for (const kind of ["wheat", "marigold"]) assert.deepEqual(at(kind), { work: "forage", tool: null }, kind);
});

test("no other action is work", () => {
  for (const a of ["none", "light1", "heavy", "cast", "hurt", "dead"] as const) assert.equal(jobOf(a, 0.7, pick, "over", 0, 0), null);
});

test("every station has a job, and its worker faces it", () => {
  for (const s of STATIONS) {
    const x = ZONES[s.zone].ox + s.x;
    assert.ok(Math.abs(stationYaw(s.kind, s.zone, x - 1, s.z)! - Math.PI / 2) < 1e-6 || STATIONS.some((o) => o !== s && o.zone === s.zone && o.kind === s.kind), s.id);
    assert.equal(stationYaw(s.kind, s.zone, x + 50, s.z + 500), null);
    assert.notEqual(stationJob(s.kind).work, "make", s.kind);
  }
  assert.deepEqual(stationJob("something newer"), { work: "make", tool: null });
});

test("a stroke of work bites once", () => {
  const w = new BlowWatch();
  w.hear(1, "gather");
  assert.equal(w.strike(0.3, true, workPeak("chop")), null);
  assert.equal(w.strike(0.5, true, workPeak("chop")), "gather");
  assert.equal(w.strike(0.9, true, workPeak("chop")), null);
});

test("someone gathering kneels: one knee and the other foot on the ground, the hips between them", async () => {
  const { Poser, buildHuman, poseHuman } = await import("../engine/rig.ts");
  const { kneel } = await import("./peertools.ts");
  const rig = buildHuman({ skin: 0xc8a088, hair: 0x2a2118, hairStyle: "short", shirt: 0xa89a72, coat: 0x5e6b45, trousers: 0x4a4036, boots: 0x3a3026 } as Parameters<typeof buildHuman>[0]);
  const poser = new Poser(rig);
  for (let i = 0; i < 60; i++) {
    poseHuman(poser, { t: i / 60, move: 0, phase: 0, action: "gather", at: 0.45, block: false, armed: false }, 1 / 60);
    kneel(rig, 1);
  }
  rig.group.updateMatrixWorld(true);
  const at = (b: string) => rig.bones[b].getWorldPosition(rig.group.position.clone());
  const knee = at("shinL"), foot = at("footR"), hips = at("hips"), back = at("footL");
  assert.ok(knee.y > 0.02 && knee.y < 0.12, "knee " + knee.y);
  assert.ok(foot.y > 0.045 && foot.y < 0.12, "foot " + foot.y);
  assert.ok(foot.z > hips.z + 0.2 && back.z < hips.z - 0.2, "one foot ahead, one behind");
});
