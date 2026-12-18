// STEVIE-02: Stevie's Grill Hands on the Burger Land lane.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import { BEASTS } from "../../data/codex.ts";
import { MEN_KINDS } from "../../data/marks.ts";
import { MOB_XP } from "../../data/progression.ts";
import { MOB_LOOT, MOB_SPAWNS } from "../../data/world.ts";
import { ITEMS } from "../../data/items.ts";
import { ZONES } from "../../data/zones.ts";

const here = (p: string) => new URL(p, import.meta.url);
const burgerSrc = readFileSync(here("../../world/zones/burger.ts"), "utf8");
const mobsSrc = readFileSync(here("../mobs.ts"), "utf8");
const grill = MOB_SPAWNS.filter(([, kind]) => kind === "grillhand");

// the lane's centre line, as burger.ts draws it (the test below fails if burger.ts changes it)
const LANE = "Math.sin(z * 0.07) * 3 * smoothstep(8, 20, z) * (1 - smoothstep(46, 56, z))";
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const laneX = (z: number) => Math.sin(z * 0.07) * 3 * smooth(8, 20, z) * (1 - smooth(46, 56, z));

test("Grill Hands stand on Burger Land's sauce lane, clear of the arch and the Griddle", () => {
  assert.ok(burgerSrc.includes(LANE), "the lane in burger.ts is the one checked here");
  assert.ok(grill.length >= 3, `a handful of Grill Hands (${grill.length})`);
  const B = ZONES.burger.bounds, G = BOSSES.stevie;
  for (const [key, , x, z, zone] of grill) {
    assert.equal(zone, "burger", key);
    assert.ok(x > B.minX && x < B.maxX && z > B.minZ && z < B.maxZ, `${key} inside Burger Land`);
    // the props are kept 4.5 m off the lane's centre, so standing within 3.4 m of it is clear ground
    assert.ok(Math.abs(x - laneX(z)) < 3.4, `${key} on the lane (${(x - laneX(z)).toFixed(2)} m off centre)`);
    assert.ok(Math.hypot(x, z - 4) > 12, `${key} clear of the bun arch, so arriving players are not set on at once`);
    assert.ok(Math.hypot(x - G.x, z - G.z) > G.r + 8, `${key} outside the Griddle, so Stevie's duel stays one on one`);
  }
  const keys = MOB_SPAWNS.map(([k]) => k);
  assert.equal(new Set(keys).size, keys.length, "spawn keys stay unique");
});

test("a Grill Hand is a whole foe: body, moves, experience, loot, codex and the Manhunter mark", () => {
  assert.match(mobsSrc, /\| "grillhand"/, "a MobKind");
  assert.match(mobsSrc, /^  grillhand: \{\n    hp: \d+/m, "its own moves and numbers");
  assert.match(mobsSrc, /grillhand: \{ urls: \[GOB_MORE\.butcher\], gob: true/, "the Cleaver Butcher body");
  assert.ok(existsSync(here("../../../../public/models/shared_mob_cleaverbutcher_a.glb")), "the body ships");
  assert.ok(MOB_XP.grillhand > MOB_XP.bandit && MOB_XP.grillhand < MOB_XP.deserter, "level-6 pay, between a bandit and a deserter");
  assert.ok(MOB_LOOT.grillhand.length > 0);
  for (const [id, n, chance] of MOB_LOOT.grillhand) {
    assert.ok(ITEMS[id], id);
    assert.ok(n > 0 && chance > 0 && chance <= 1, id);
  }
  assert.ok(BEASTS.grillhand?.name, "a codex page");
  assert.ok(MEN_KINDS.includes("grillhand"), "counts toward the Manhunter mark");
});

test("the realm update for the Grill Hands is generated and carries every one of them", () => {
  const sql = readFileSync(here("../../../../server/migrations/STEVIE-02.sql"), "utf8");
  assert.match(sql, /\('grillhand', \d+\)/);
  for (const [key] of grill) assert.ok(sql.includes(`('${key}', 'grillhand'`), key);
  assert.ok(!/create |alter |drop /i.test(sql), "data only");
});
