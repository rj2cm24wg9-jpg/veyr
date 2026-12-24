import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import type { PlayerState } from "../play/env.ts";
import { buildBanditRest, clearOf, REST } from "./bandit-rest.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const DT = 1 / 30;
type Hero = PlayerState & { vx: number; vz: number; stam: number; maxStam: number; regenT: number; action: string };
const hero = (x = 1, z = 1): Hero => ({ x, y: 0, z, yaw: 0, hp: 40, maxHp: 100, iframe: 0, blocking: false, blockT: 0, shield: false, dead: false, zone: "kingdom", vx: 0, vz: 0, stam: 10, maxStam: 100, regenT: 0, action: "none" }) as unknown as Hero;

/** The log 2 m south of a fire at the origin, looking at it. */
function camp(...players: Hero[]) {
  const said: string[] = [], keys: string[] = [], bandit = { away: 99 }, fires = { glows: [], fires: [], smoke: [], lamps: [] };
  const rest = buildBanditRest(((_c, key) => { keys.push(key); }) as typeof Put, fires as unknown as Ctx, { at: (x: number, y: number, z: number) => new Vector3(x, y, z - 2) } as Frame, new Vector3(), { players: () => players, say: (s) => said.push(s) }, (_at, r) => bandit.away < r, () => {});
  return { rest, said, keys, bandit, fires, run(seconds: number, live?: () => void) { for (let i = 0; i < seconds * 30; i++) { live?.(); rest.tend(DT); } } };
}

test("sit, mend, get up warm, and go on mending until the warmth has run out", () => {
  const p = hero(), c = camp(p);
  assert.equal(c.rest.interact.label(), "Rest by the fire");
  c.rest.interact.act();
  c.run(1);
  const place = c.rest.places.find((s) => s.at.x === p.x && s.at.z === p.z);
  assert.ok(place && p.yaw === place.yaw, "exactly on a place, facing the fire");
  assert.equal(c.rest.interact.label(), "Stand up");
  c.run(REST.fill);
  assert.equal(c.rest.state.warm, 1);
  assert.ok(p.hp > 65 && p.hp < 80 && p.stam === 100, `${p.hp} health, ${p.stam} breath`);
  assert.equal(c.said.length, 1);
  c.rest.interact.act();
  assert.equal(c.rest.state.sitting, false);
  const { kx = 0, kz = 0 } = p as { kx?: number; kz?: number };
  assert.ok(kz > 1.5 && Math.hypot(kx, kz) / 9 > 0.15, "and off the exact spot, towards the fire, so that he is drawn standing");
  const up = p.hp;
  p.maxHp = 1000;
  c.run(30);
  assert.ok(Math.abs(p.hp - up - 30) < 0.5, `${p.hp - up} in 30 s`);
  c.run(REST.last - 29);
  assert.equal(c.rest.state.warm, 0);
  const cold = p.hp;
  c.run(10);
  assert.equal(p.hp, cold, "and no longer");
});

test("a blow, a bandit, a step, a swing or a raised shield has you up at once; health never passes its most", () => {
  const cases: [string, (p: Hero, c: ReturnType<typeof camp>) => void, number][] = [
    ["blow", (p) => (p.regenT = 6), 1], ["bandit", (_p, c) => (c.bandit.away = REST.alarm - 1), 1],
    ["step", (p) => (p.vx = 0.4), 0], ["swing", (p) => (p.action = "light1"), 0], ["shield", (p) => (p.blocking = true), 0], ["death", (p) => (p.dead = true), 0],
  ];
  for (const [what, live, words] of cases) {
    const p = hero(), c = camp(p);
    p.hp = 99;
    c.rest.interact.act();
    c.run(2);
    assert.ok(c.rest.state.sitting && p.hp === 100, what);
    live(p, c);
    c.run(DT);
    assert.equal(c.rest.state.sitting, false, what);
    assert.equal(c.said.length, words, what);
    if (what === "death") assert.equal(c.rest.state.warm, 0);
  }
});

test("warmth mends nothing while a blow is fresh", () => {
  const p = hero(), c = camp(p);
  c.rest.interact.act();
  c.run(3);
  p.regenT = 6;
  c.run(DT);
  const hp = p.hp;
  c.run(4);
  assert.equal(p.hp, hp);
  assert.ok(c.rest.state.warm > 0, "but it is not lost");
});

test("no prompt with a bandit up nearby, a fresh wound, or both places taken; the second player gets the other place", () => {
  const p = hero(), c = camp(p);
  c.bandit.away = REST.safe - 1;
  assert.equal(c.rest.interact.label(), null);
  c.rest.interact.act();
  assert.equal(c.rest.state.sitting, false);
  c.bandit.away = 99;
  p.regenT = 1;
  assert.equal(c.rest.interact.label(), null);
  const [a, b] = c.rest.places, late = hero(a.at.x, a.at.z), one = hero(a.at.x, a.at.z), two = hero(b.at.x, b.at.z);
  const d = camp(late, one);
  d.rest.interact.act();
  d.run(1);
  assert.ok(late.x === b.at.x && late.z === b.at.z);
  assert.equal(camp(late, one, two).rest.interact.label(), null);
});

test("arriving at a run does not throw you straight off again", () => {
  const p = hero(), c = camp(p);
  c.rest.interact.act();
  c.run(1, () => (p.vx = 0.5));
  assert.ok(c.rest.state.sitting);
  c.run(0.2);
  c.run(0.1, () => (p.vx = 0.5));
  assert.equal(c.rest.state.sitting, false);
});

test("the log adds no new mesh, light or smoke to the camp", () => {
  const c = camp(hero());
  assert.deepEqual([...new Set(c.keys)], ["bark"]);
  assert.equal(Object.values(c.fires).flat().length, 0);
});

test("the warmth card stands clear of whatever is under the health bars", () => {
  const quest = { left: 14, right: 286, top: 200, bottom: 260 }, meal = { left: 10, right: 240, top: 262, bottom: 300 }, compass = { left: 300, right: 700, top: 195, bottom: 240 };
  assert.equal(clearOf([compass], 14, 272, 195, 38), 195);
  assert.equal(clearOf([quest, compass], 14, 272, 195, 38), 265);
  assert.equal(clearOf([meal, quest], 14, 272, 195, 38), 305);
  assert.equal(clearOf([{ ...quest, top: 240 }], 14, 272, 195, 38), 195, "room between is room enough");
});
