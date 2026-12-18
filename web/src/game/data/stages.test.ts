import assert from "node:assert/strict";
import test from "node:test";
import { BOSSES } from "./bosses.ts";
import { BASE_RECIPES, PLAY_ITEMS, RECIPES } from "./items.ts";
import { ORES, SEAMS, type Ore } from "./mining.ts";
import { SHOPS } from "./shops.ts";
import { STAGES, bossLock, oresOf, recipesOf, stageOf, stageOfBoss, stageSummary } from "./stages.ts";

const ALL = [...RECIPES, ...BASE_RECIPES];
const sold = new Set(Object.values(SHOPS).flatMap((s) => s.stock.map(([id]) => id)));
const pickTier = (id: string) => (PLAY_ITEMS[id]?.moveset.includes("pick") ? PLAY_ITEMS[id].tier : 0);
/** The best pick a character can lay hands on by the end of stage n: bought, made, or won from a boss by then. */
function bestPick(n: number) {
  let best = 0;
  for (const id of sold) best = Math.max(best, pickTier(id));
  for (const r of ALL) if (stageOfBoss(r.boss).n <= n) best = Math.max(best, pickTier(r.out));
  for (const s of STAGES) if (s.boss && s.n <= n) for (const [id] of BOSSES[s.boss].rewards) best = Math.max(best, pickTier(id));
  return best;
}

test("the stages run boss by boss, each boss is a real one, and Bram gates nothing", () => {
  assert.deepEqual(STAGES.map((s) => s.n), [1, 2, 3, 4, 5]);
  assert.equal(STAGES[0].boss, null);
  for (const s of STAGES.slice(1)) assert.ok(BOSSES[s.boss!], s.boss!);
  assert.deepEqual(STAGES.slice(1).map((s) => s.boss), ["cookie", "boe", "finlay", "grave_king"]);
  for (const o of Object.keys(ORES) as Ore[]) assert.notEqual((ORES[o] as { boss?: string }).boss, "bram", o);
  for (const r of ALL) {
    assert.notEqual(r.boss, "bram", r.id);
    if (r.boss) assert.ok(BOSSES[r.boss], r.id);
  }
});

test("no softlock: every ore a stage wakes can be broken with a pick that stage (or an earlier one) puts in reach", () => {
  for (const s of STAGES) for (const o of oresOf(s)) assert.ok(bestPick(s.n) >= ORES[o].tier, `${o} wakes in stage ${s.n} but the best pick by then is tier ${bestPick(s.n)}`);
  // and the ladder is a ladder: each stage puts a stronger pick in reach than the one before, up to the last
  for (let n = 2; n <= STAGES.length; n++) assert.ok(bestPick(n) >= bestPick(n - 1));
  assert.ok(bestPick(5) > bestPick(4) && bestPick(4) > bestPick(2), "the later bosses each raise the pick ceiling");
});

test("the hardest ores are scarce: rarer ores pay less, take more blows, regrow slower and pay more XP", () => {
  const order = ["common", "uncommon", "rare", "epic", "legendary"];
  const ores = Object.values(ORES).sort((a, b) => order.indexOf(a.rarity) - order.indexOf(b.rarity) || a.tier - b.tier);
  for (let i = 1; i < ores.length; i++) {
    const [a, b] = [ores[i - 1], ores[i]];
    if (order.indexOf(a.rarity) === order.indexOf(b.rarity)) continue;
    assert.ok(b.yield <= a.yield && b.hits >= a.hits && b.respawn >= a.respawn && b.xp >= a.xp, `${a.item} -> ${b.item}`);
  }
  const seams = (r: string) => SEAMS.filter((s) => ORES[s.ore].rarity === r).length;
  assert.ok(seams("legendary") < seams("rare") && seams("rare") < seams("common"), "fewer seams the rarer the ore");
  for (const o of Object.keys(ORES) as Ore[]) assert.ok(SEAMS.some((s) => s.ore === o), `${o} has a seam somewhere`);
});

test("a stage's forge-work never asks for an ore that wakes later and is sold nowhere", () => {
  const oreStage = new Map((Object.keys(ORES) as Ore[]).map((o) => [ORES[o].item, stageOfBoss((ORES[o] as { boss?: string }).boss).n]));
  // a recipe that eats a boss's drop (Boe's fang, the king's marrow) cannot be made before that boss either
  const dropStage = new Map(Object.values(BOSSES).flatMap((b) => b.rewards.map(([id]) => [id, stageOfBoss(b.id).n] as const)));
  for (const r of ALL) {
    const n = Math.max(stageOfBoss(r.boss).n, ...r.inputs.map((i) => dropStage.get(i.id) ?? 1));
    for (const i of r.inputs) {
      const at = oreStage.get(i.id);
      if (at === undefined || sold.has(i.id)) continue;
      assert.ok(at <= n, `${r.id} (stage ${n}) needs ${i.id}, which wakes in stage ${at}`);
    }
  }
});

test("a character's stage follows the bosses it has beaten, and locks name the boss", () => {
  const beat = (...ids: string[]) => (b: string) => ids.includes(b);
  assert.equal(stageOf(beat()).n, 1);
  assert.equal(stageOf(beat("cookie")).n, 2);
  assert.equal(stageOf(beat("cookie", "boe", "finlay", "grave_king")).n, 5);
  assert.equal(stageOf(beat("boe")).n, 1, "the road is walked in order: Boe without Cookie still leaves iron asleep");
  assert.equal(bossLock("boe", beat()), "Defeat Boe first");
  assert.equal(bossLock("boe", beat("boe")), null);
  assert.equal(bossLock(undefined, beat()), null);
  for (const s of STAGES.slice(1)) {
    assert.ok(oresOf(s).length > 0, `stage ${s.n} wakes an ore`);
    assert.ok(recipesOf(s).length > 0, `stage ${s.n} opens forge-work`);
    assert.match(stageSummary(s), /Woken: /);
  }
});
