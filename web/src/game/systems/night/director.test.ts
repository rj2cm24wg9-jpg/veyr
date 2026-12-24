import assert from "node:assert/strict";
import { test } from "node:test";
import { NIGHT_SLOTS, type NightSlot } from "../../data/night.ts";
import { MOB_SPAWNS, MOB_LOOT } from "../../data/world.ts";
import { MOB_XP } from "../../data/progression.ts";
import { SHRINES, STATIONS, ZONES } from "../../data/zones.ts";
import { BEASTS } from "../../data/codex.ts";
import { mineInside } from "../../world/mineLayout.ts";
import { MAX_ACTIVE, MAX_ELITE, REST, REST_AT, WAKE_MAX, WAKE_MIN, nightOf, nightRoll, plan, type DirectorView } from "./director.ts";

const view = (o: Partial<DirectorView>): DirectorView => ({
  hour: 23, zone: "over", x: 0, z: 0, now: 1000, active: new Map(), died: new Map(), roll: () => 0, ...o,
});
const slot = (o: Partial<NightSlot> & { key: string }): NightSlot => ({ kind: "warg", zone: "over", x: 40, z: 0, group: o.key, when: "night", ...o });

// ------------------------------------------------------------------ the data
test("every night slot has its own key, a creature the game knows, loot, xp and a bestiary page", () => {
  const keys = new Set([...MOB_SPAWNS.map((s) => s[0]), ...NIGHT_SLOTS.map((s) => s.key)]);
  assert.equal(keys.size, MOB_SPAWNS.length + NIGHT_SLOTS.length, "keys are unique across both tables");
  for (const s of NIGHT_SLOTS) {
    assert.ok(MOB_LOOT[s.kind]?.length, s.kind + " loot");
    assert.ok(MOB_XP[s.kind] > 0, s.kind + " xp");
    assert.ok(BEASTS[s.kind], s.kind + " bestiary");
  }
});

test("every slot stands inside its zone, clear of shrines, stations and the day's foes", () => {
  for (const s of NIGHT_SLOTS) {
    const b = ZONES[s.zone].bounds;
    const m = ZONES[s.zone].indoor ? 2 : 10;
    assert.ok(s.x > b.minX + m && s.x < b.maxX - m && s.z > b.minZ + m && s.z < b.maxZ - m, s.key + " in bounds");
    for (const sh of SHRINES) if (sh.zone === s.zone) assert.ok(Math.hypot(sh.x - s.x, sh.z - s.z) > 30, s.key + " near shrine " + sh.id);
    for (const st of STATIONS) if (st.zone === s.zone) assert.ok(Math.hypot(st.x - s.x, st.z - s.z) > 30, s.key + " near station " + st.id);
    for (const [k, , x, z, zn] of MOB_SPAWNS) if (zn === s.zone) assert.ok(Math.hypot(x - s.x, z - s.z) >= 6, s.key + " on top of " + k);
  }
});

test("every mine slot stands on open floor, with room around it, never in the rock", () => {
  // the director keeps a slot asleep where the ground is closed, so a slot in the rock would never wake
  for (const s of NIGHT_SLOTS.filter((s) => s.zone === "mine")) {
    for (let a = 0; a < 16; a++) {
      const t = (a / 16) * Math.PI * 2;
      assert.ok(mineInside(s.x + Math.cos(t) * 1.5, s.z + Math.sin(t) * 1.5), `${s.key} at ${s.x},${s.z} is within 1.5 m of the rock`);
    }
    assert.ok(mineInside(s.x, s.z), `${s.key} at ${s.x},${s.z} is in the rock`);
  }
});

test("groups are tight inside and kept apart from each other", () => {
  const groups = new Map<string, NightSlot[]>();
  for (const s of NIGHT_SLOTS) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
  const c = (l: NightSlot[]) => [l.reduce((a, s) => a + s.x, 0) / l.length, l.reduce((a, s) => a + s.z, 0) / l.length];
  for (const [id, l] of groups) {
    assert.ok(l.every((s) => s.zone === l[0].zone && s.when === l[0].when && s.chance === l[0].chance && s.elite === l[0].elite), id + " agrees with itself");
    const [cx, cz] = c(l);
    for (const s of l) assert.ok(Math.hypot(s.x - cx, s.z - cz) < 10, id + " is tight");
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) assert.ok(Math.hypot(l[i].x - l[j].x, l[i].z - l[j].z) >= 3, id + " members not stacked");
    for (const [o, ol] of groups) {
      if (o <= id || ol[0].zone !== l[0].zone) continue;
      const [ox, oz] = c(ol);
      assert.ok(Math.hypot(ox - cx, oz - cz) >= 16, `${id} and ${o} are too close`);
    }
  }
});

test("every land outside the mine has night-only creatures, and the mine is dangerous at every hour", () => {
  for (const z of ["over", "kingdom", "hunt", "mire", "waste"] as const) assert.ok(NIGHT_SLOTS.some((s) => s.zone === z && s.when === "night"), z);
  const mine = NIGHT_SLOTS.filter((s) => s.zone === "mine");
  assert.ok(mine.length >= 4 && mine.every((s) => s.when === "always"));
  assert.ok(NIGHT_SLOTS.filter((s) => s.elite).every((s) => s.chance !== undefined && s.chance < 0.5), "elites are rare");
});

// ------------------------------------------------------------------ the rules
test("night slots wake only at night; always slots at any hour", () => {
  const slots = [slot({ key: "n" }), slot({ key: "a", when: "always", x: -40, group: "a" })];
  assert.deepEqual(plan(slots, view({ hour: 12 })).wake.map((s) => s.key), ["a"]);
  assert.deepEqual(plan(slots, view({ hour: 23 })).wake.map((s) => s.key).sort(), ["a", "n"]);
  assert.deepEqual(plan(slots, view({ hour: 4 })).wake.map((s) => s.key).sort(), ["a", "n"]);
  assert.deepEqual(plan(slots, view({ hour: 6 })).wake.map((s) => s.key), ["a"]);
});

test("nothing wakes beside the player, far away, or in another land", () => {
  assert.equal(plan([slot({ key: "k", x: WAKE_MIN - 1 })], view({})).wake.length, 0);
  assert.equal(plan([slot({ key: "k", x: WAKE_MAX + 1 })], view({})).wake.length, 0);
  assert.equal(plan([slot({ key: "k", x: 40, zone: "hunt" })], view({})).wake.length, 0);
  assert.equal(plan([slot({ key: "k", x: 40 })], view({})).wake.length, 1);
  // a group whose centre is far enough but one of whose members is not: it waits
  const pack = [slot({ key: "p1", group: "p", x: 30 }), slot({ key: "p2", group: "p", x: WAKE_MIN - 4 })];
  assert.equal(plan(pack, view({})).wake.length, 0);
});

test("a zone holds at most MAX_ACTIVE night foes and MAX_ELITE elites, nearest groups first", () => {
  const slots: NightSlot[] = [];
  for (let i = 0; i < 12; i++) slots.push(slot({ key: "s" + i, x: 30 + i * 3 }));
  const p = plan(slots, view({}));
  assert.equal(p.wake.length, MAX_ACTIVE);
  assert.deepEqual(p.wake.map((s) => s.key), slots.slice(0, MAX_ACTIVE).map((s) => s.key));
  const busy = new Map(slots.slice(0, 5).map((s) => [s.key, false] as [string, boolean]));
  assert.equal(plan(slots, view({ active: busy })).wake.length, MAX_ACTIVE - 5);
  const elites = [slot({ key: "e1", elite: true, chance: 1, x: 30 }), slot({ key: "e2", elite: true, chance: 1, x: 40 })];
  assert.equal(plan(elites, view({})).wake.length, MAX_ELITE);
  assert.equal(plan(elites, view({ active: new Map([["e1", false]]) })).wake.length, 0);
});

test("a rare group wakes only on the nights its roll comes up", () => {
  const s = [slot({ key: "r", chance: 0.3 })];
  assert.equal(plan(s, view({ roll: () => 0.29 })).wake.length, 1);
  assert.equal(plan(s, view({ roll: () => 0.3 })).wake.length, 0);
  // over many nights about three in ten
  let hits = 0;
  for (let n = 0; n < 2000; n++) if (nightRoll(n, "wa_wraith") < 0.3) hits++;
  assert.ok(hits > 500 && hits < 700, String(hits));
  assert.equal(nightRoll(7, "g"), nightRoll(7, "g"));
  assert.equal(nightOf(10, 23), 10);
  assert.equal(nightOf(11, 3), 10, "the small hours belong to the night before");
});

test("a killed slot rests before it wakes again", () => {
  const s = [slot({ key: "k" })];
  assert.equal(plan(s, view({ now: 1000, died: new Map([["k", 1000 - REST + 1]]) })).wake.length, 0);
  assert.equal(plan(s, view({ now: 1000, died: new Map([["k", 1000 - REST]]) })).wake.length, 1);
});

test("dawn and distance put idle foes to rest; a foe that is fighting stays", () => {
  const s = [slot({ key: "k", x: 40 })];
  assert.deepEqual(plan(s, view({ hour: 7, active: new Map([["k", false]]) })).rest, ["k"]);
  assert.deepEqual(plan(s, view({ hour: 7, active: new Map([["k", true]]) })).rest, []);
  assert.deepEqual(plan(s, view({ x: 40 - REST_AT - 1, active: new Map([["k", false]]) })).rest, ["k"]);
  assert.deepEqual(plan(s, view({ zone: "hunt", active: new Map([["k", false]]) })).rest, ["k"]);
  assert.deepEqual(plan(s, view({ active: new Map([["k", false]]) })).rest, [], "night, near: it stays");
});

test("closed ground keeps a slot asleep", () => {
  const s = [slot({ key: "k" })];
  assert.equal(plan(s, view({ open: () => false })).wake.length, 0);
});

test("the real table never puts more than the budget in a land, wherever the player stands", () => {
  for (const zone of ["over", "kingdom", "hunt", "mire", "waste", "mine"] as const) {
    const b = ZONES[zone].bounds;
    for (let x = b.minX; x <= b.maxX; x += 8) {
      for (let z = b.minZ; z <= b.maxZ; z += 8) {
        const p = plan(NIGHT_SLOTS, view({ zone, x, z, roll: () => 0 }));
        assert.ok(p.wake.length <= MAX_ACTIVE);
        assert.ok(p.wake.filter((s) => s.elite).length <= MAX_ELITE);
        for (const s of p.wake) assert.ok(Math.hypot(s.x - x, s.z - z) >= WAKE_MIN);
      }
    }
  }
});
