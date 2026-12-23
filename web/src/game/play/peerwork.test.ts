import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROCKS, type Spot, jobOf, stationJob, stationYaw, workPeak } from "./peerwork.ts";
import { BlowWatch } from "./peerblow.ts";
import { ITEMS } from "../data/items.ts";
import { CREEK, IRON } from "../world/layout.ts";
import { STATIONS, ZONES } from "../data/zones.ts";
import { NODE_DEFS } from "../data/world.ts";
import { chopSeconds } from "../rules.ts";
import { REVIVE } from "../systems/net/events.ts";

const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
const sword = ITEMS.wpn_iron_sword;
const pick = ITEMS.wpn_iron_pick;
const sent = (s: number) => Math.round(s * 100) / 100;
const open: Spot = { zone: "over", x: 0, z: 0, yaw: 0, carcass: Infinity, fallen: Infinity };
const field = (dur: number, held = sword, at: Partial<Spot> = {}) => jobOf("gather", sent(dur), held, { ...open, ...at });

test("each axe's stroke is known by its length, and the axe is drawn", () => {
  const bag = (def: string) => [{ uid: "a", def, count: 1, equipped: false }] as Parameters<typeof chopSeconds>[0];
  assert.deepEqual(field(chopSeconds([])), { work: "chop", tool: "wpn_stone_hatchet" });
  for (const def of ["wpn_stone_hatchet", "wpn_iron_axe", "wpn_graveiron_axe"]) assert.deepEqual(field(chopSeconds(bag(def))), { work: "chop", tool: def });
  assert.equal(field(1.2, ITEMS.wpn_iron_axe)!.tool, undefined, "an axe already in hand stays there");
});

test("foraging is done with bare hands, at every rank of the forager's mark", () => {
  for (const mark of [0, 0.15, 0.3, 0.45]) assert.deepEqual(field(0.62 * (1 - mark)), { work: "forage", tool: null });
  assert.ok(game.includes("0.62 * (1 - marks.forage)"), "Game.ts still uses this length");
});

test("a carcass is dressed with a knife, a friend is pulled up with bare hands, and neither is taken for the other", () => {
  const revive = { work: "revive", tool: null };
  const dress = { work: "dress", tool: "wpn_stone_knife" };
  assert.deepEqual(field(1.1, sword, { carcass: 2 }), dress);
  assert.equal(field(1.1, ITEMS.wpn_steel_dagger, { carcass: 2 })!.tool, undefined, "their own dagger does");
  assert.deepEqual(field(1.1, sword, { fallen: 2 }), revive);
  assert.deepEqual(field(1.1), revive, "no knife without a carcass");
  assert.deepEqual(field(1.1, sword, { carcass: 2, fallen: 1 }), revive);
  assert.deepEqual(field(1.1, sword, { carcass: 1, fallen: 2 }), dress);
  for (const s of [REVIVE.channelS + 0.3, REVIVE.arenaChannelS + 0.3]) assert.deepEqual(field(s, sword, { carcass: 1 }), revive, "the realm's hold");
  assert.equal(game.split('startAction("gather", 1.1,').length, 3, "Game.ts: these two jobs and no others take 1.1 s");
});

test("rock is worked with a pick that can bite it, held or not; loose stone is picked up", () => {
  assert.deepEqual(field(0.7, pick), { work: "mine", tool: undefined });
  assert.deepEqual(field(0.62, pick), { work: "mine", tool: undefined });
  const at = (id: string, turn = 0) => {
    const r = ROCKS.find((n) => n.id === id)!;
    return field(0.62, sword, { zone: r.zone, x: r.x - 2, z: r.z, yaw: Math.PI / 2 + turn });
  };
  for (const [id, tool] of [["copper_1", "wpn_stone_pick"], ["coal_k0", "wpn_copper_pick"], ["iron_0", "wpn_iron_pick"], ["iron_h0", "wpn_iron_pick"], ["blackiron_m0", "wpn_fangbreaker"]]) {
    assert.deepEqual(at(id), { work: "mine", tool }, id);
    assert.ok(ITEMS[tool].tier >= ROCKS.find((r) => r.id === id)!.tier, id);
  }
  for (const id of ["stone_0", "flint_2", "stone_w0"]) assert.deepEqual(at(id), { work: "glean", tool: null }, id);
  assert.deepEqual(at("copper_1", 1), { work: "forage", tool: null }, "turned to something else");
  const wheat = NODE_DEFS.find((n) => n.kind === "wheat")!;
  assert.deepEqual(field(0.62, sword, { zone: wheat.zone, x: ZONES[wheat.zone].ox + wheat.x! - 1, z: wheat.z!, yaw: Math.PI / 2 }), { work: "forage", tool: null });
});

test("every rock's place is known, and the Hearthfen's is where its builder puts it", () => {
  assert.equal(ROCKS.length, NODE_DEFS.filter((d) => ["flint", "stone", "copper", "iron", "coal", "blackiron"].includes(d.kind)).length);
  const src = readFileSync(new URL("../world/overworld.ts", import.meta.url), "utf8");
  const near = (x: number, off: number) => {
    let best = CREEK[0];
    for (const c of CREEK) if (Math.abs(c[0] - x) < Math.abs(best[0] - x)) best = c;
    return [best[0], best[1] + off];
  };
  const is = (kind: string, at: number[][]) => assert.deepEqual(ROCKS.filter((r) => r.zone === "over" && r.id.startsWith(kind)).map((r) => [r.x, r.z]), at, kind);
  for (const kind of ["flint", "copper"]) is(kind, [...src.match(new RegExp(kind + "Spots = \\[(.*)\\];"))![1].matchAll(/creekAt\((-?[\d.]+), (-?[\d.]+)\)/g)].map((m) => near(+m[1], +m[2])));
  is("stone", JSON.parse(src.match(/of \((\[\[.*\]\]) as \[number, number\]\[\]\)\.entries\(\)\) mkNode\("stone_"/)![1]));
  assert.ok(src.includes('mkNode("iron_0", "iron", IRON.x, IRON.z, 4)') && src.includes('mkNode("iron_1", "iron", IRON.x - 3, IRON.z + 30, 4)'));
  is("iron", [[IRON.x, IRON.z], [IRON.x - 3, IRON.z + 30]]);
});

test("no other action is work", () => {
  for (const a of ["none", "light1", "heavy", "cast", "hurt", "dead"] as const) assert.equal(jobOf(a, 0.7, pick, open), null);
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
