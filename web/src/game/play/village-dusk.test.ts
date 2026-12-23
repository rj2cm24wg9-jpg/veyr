// Hearthfen's evening: who goes round with the lanterns, and the way home round the houses.
//   node --experimental-strip-types --test src/game/play/village-dusk.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Crowd, CROWD_BUDGET } from "./crowd.ts";
import { HEARTHFEN_LIFE } from "./village-life.ts";
import { MARKET } from "../world/hearthfen-market.ts";
import { EVENINGS, HOMES, ROUND, ROUND_FROM, lanternRound, underLamp, wayHome } from "./village-dusk.ts";

test("every villager has a home, and Low's few people include the lamplighters", () => {
  for (const j of HEARTHFEN_LIFE) assert.ok(HOMES[EVENINGS[j.id].home], j.id);
  const lamps = HEARTHFEN_LIFE.map((j) => !!EVENINGS[j.id].lamps);
  assert.ok(lamps.filter(Boolean).length >= 4 && lamps.lastIndexOf(true) < CROWD_BUDGET.low.people);
});

test("the way home goes round a wall, and says so when there is none", () => {
  const wall = (x: number, z: number) => !(Math.abs(x) < 1 && z < 10);
  const way = wayHome({ x: -8, z: 0 }, { x: 8, z: 0 }, wall)!;
  assert.deepEqual(way.at(-1), { x: 8, z: 0 });
  let at = { x: -8, z: 0 };
  for (const p of way) {
    for (let k = 0; k <= 50; k++) assert.ok(wall(at.x + ((p.x - at.x) * k) / 50, at.z + ((p.z - at.z) * k) / 50));
    at = p;
  }
  assert.equal(wayHome({ x: -8, z: 0 }, { x: 8, z: 0 }, (x) => Math.abs(x) > 1), null);
});

const LAMPS = [[3.5, -18], [-1.8, -8], [3.4, 1.5], [-1.6, 13], [3.6, 22], [8, 3.5], [22, 3.2], [-6, -2]].map(([x, z]) => ({ x, z }));

test("the round is the village's own: from Corrin's stall, one after another, inside its half hour", () => {
  assert.deepEqual({ x: MARKET.stall.x, z: MARKET.stall.z }, ROUND_FROM);
  const round = lanternRound(LAMPS);
  assert.deepEqual(new Set(round.map((l) => l.lamp)), new Set(LAMPS));
  assert.equal(round[0].due, ROUND[0]);
  assert.equal(round.at(-1)!.due, ROUND[1]);
  for (let i = 1; i < round.length; i++) assert.ok(round[i].due > round[i - 1].due);
});

test("a lantern is reached from the side they come from, or round the back when that is blocked", () => {
  const l = { x: 0, z: 0 };
  assert.ok(underLamp(l, { x: 0, z: 9 }, () => true)!.z > 0.5);
  assert.ok(underLamp(l, { x: 0, z: 9 }, (_x, z) => z < 0)!.z < 0);
  assert.equal(underLamp(l, { x: 0, z: 9 }, () => false), null);
});

test("an evening on Low: somebody is reaching up as lanterns catch, everyone gets home, and out again in the morning", () => {
  const live = [...LAMPS]; // as the game keeps it: one list, emptied and filled
  const crowd = new Crowd(new THREE.Group(), "town", [], "low", "t", () => 0, HEARTHFEN_LIFE);
  const free = (x: number, z: number) => ({ x, z }), away = { x: 200, z: 200 }, cam = { x: 0, z: 0 };
  const due = new Map(lanternRound(LAMPS).map((l) => [l.lamp as object, l.due]));
  const attended = new Set<object>();
  const run = (from: number, to: number) => {
    for (let h = from; h < to; h += 0.1 / 90) {
      crowd.update(0.1, false, true, () => 0, free, away, cam, h, live);
      live.splice(0, live.length, ...LAMPS.filter((l) => h > due.get(l)!));
      for (const l of LAMPS) if (Math.abs(h - due.get(l)!) < 0.2 / 90 && crowd.roll().some((p) => p.clip === "light" && Math.hypot(p.x - l.x, p.z - l.z) < 1.2)) attended.add(l);
    }
  };
  run(17.5, 18.1);
  assert.ok(crowd.roll().every((p) => p.day === "out"));
  run(18.1, 19.3);
  assert.ok(attended.size >= 5, `${attended.size} of ${LAMPS.length} lanterns had somebody at them`);
  run(19.3, 20.9);
  assert.ok(crowd.roll().every((p) => p.day === "in" && !p.show), JSON.stringify(crowd.roll()));
  run(6.3, 6.4);
  assert.ok(crowd.roll().every((p) => p.day === "out" && p.show));
  crowd.dispose();
});
