import assert from "node:assert/strict";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import test from "node:test";
import * as THREE from "three";
import ts from "typescript";
import type { BossEnv } from "../play/bossapi";

// as play/bosses/bram.test.ts loads him: the real Bram, with nothing that needs a browser
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
  load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    if (result.source == null) return result;
    const source = result.source.toString();
    if (url.endsWith("/mobs.ts")) return { ...result, format: "module", source: ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext } }).outputText };
    if (url.endsWith("/gobkit.ts")) return { ...result, format: "module", source: stripTypeScriptTypes(source.replace("const p = shared()", "return Promise.reject(new Error('No WebGL in Node')); const p = shared()")) };
    return result;
  },
});
const { Bram } = await import("../play/bosses/bram.ts").finally(() => hooks.deregister());
const { buildHuman } = await import("../engine/rig.ts");
const { seedRng } = await import("../engine/rng.ts");
const { REST, bramDown, bramRest } = await import("./bram-rest.ts");

const STEP = 0.05;
function realm() {
  const world = new THREE.Group(), foe = { x: 41, z: 116.5, zone: "over", dead: false };
  const none = () => {}, quiet = new Proxy({}, { get: () => none });
  const env = {
    time: 0, player: foe, players: () => [foe], party: () => 1, parent: () => world, heard: () => true, audio: quiet, speak: none, hazard: none,
    decals: { get: () => ({ show: none }), release: none }, hurt: none, floater: none, sparks: quiet, dust: quiet, flashes: quiet, shake: none,
    col: { resolve: (x: number, z: number) => ({ x, z }) }, groundAt: () => 3, blocked: () => false, combat: none,
  };
  // a crowd in front of him in the list: a player, and a camp brute with his very shoulders
  for (const look of [{ height: 1.8, frame: 1 }, { height: 2.15, frame: 1.35 }]) world.add(buildHuman({ skin: 0, hair: 0, hairStyle: "bald", shirt: 0, trousers: 0, boots: 0, ...look } as Parameters<typeof buildHuman>[0]).group);
  const spawn = () => new Bram(env as unknown as BossEnv, world);
  let now = 100;
  /** Runs him for so many seconds, and says how far the sap had set at each step. */
  const run = (bram: InstanceType<typeof Bram> | null, rest: (now: number) => number, seconds: number, each: (i: number) => void = none) =>
    Array.from({ length: Math.round(seconds / STEP) }, (_, i) => { env.time += STEP; now += STEP; each(i); bram?.update(STEP, true); world.updateMatrixWorld(true); return rest(now); });
  return { world, foe, spawn, run, pass: (s: number) => (now += s) };
}

test("the sap runs while he sleeps and through every move of the fight, and goes out once, slowly, when he falls", () => {
  for (let seed = 1; seed <= 6; seed++) {
    seedRng(seed);
    const r = realm(), bram = r.spawn(), rest = bramRest(r.world), seen = new Set<string>();
    const asleep = r.run(bram, rest, 3);
    bram.startIntro();
    const fight = r.run(bram, rest, 150, (i) => {
      seen.add(bram.st);
      r.foe.x = 40 + Math.cos(i / 90) * (3 + 3 * Math.sin(i / 200)); r.foe.z = 114 + Math.sin(i / 90) * 5;
      if (i % 300 === 200) bram.netHit(Math.max(1, Math.round(600 - i * 0.2)), r.foe.x, r.foe.z, true, false);
    });
    assert.ok(["tell", "swing", "recover", "enrage"].every((s) => seen.has(s)), [...seen].join());
    assert.ok([...asleep, ...fight].every((k) => k === 0), `awake, seed ${seed}`);
    bram.netHit(0, r.foe.x, r.foe.z, false, false);
    const fall = r.run(bram, rest, 16);
    assert.equal(bram.st, "dead");
    assert.ok(fall.every((k, i) => k >= (fall[i - 1] ?? 0)), "never back while he lies there");
    const from = fall.findIndex((k) => k > 0) * STEP, to = fall.indexOf(1) * STEP;
    assert.ok(from > REST.after && Math.abs(to - from - REST.ebb) < 0.2, `${from} to ${to}`);
  }
  seedRng(null);
});

test("a realm that has beaten him has it out from the first look, and a rematch or a new life brings it back", () => {
  const r = realm(), rest = bramRest(r.world);
  assert.ok(r.run(null, rest, 1).every((k) => k === 0), "awake while he is not there to ask");
  const bram = r.spawn();
  bram.setDead();
  assert.ok(r.run(bram, rest, 1).every((k) => k === 1), "beaten long since");
  bram.reset(); // Game.ts startRematch
  const up = r.run(bram, rest, 5);
  assert.ok(up[0] > 0.9 && up.at(-1) === 0);
  bram.setDead();
  r.pass(30); // away in another zone when a friend beats him
  assert.equal(r.run(bram, rest, STEP)[0], 1);
  r.world.remove(bram.rig.group); // the zone let go and built again, another realm
  const next = r.spawn();
  assert.equal(r.run(next, rest, 5).at(-1), 0);
});

test("only his own body is asked", () => {
  const r = realm(), down = bramDown(r.world);
  r.world.updateMatrixWorld(true);
  assert.equal(down(), undefined);
  const bram = r.spawn();
  r.world.updateMatrixWorld(true);
  assert.equal(down(), false);
  bram.setDead();
  r.world.updateMatrixWorld(true);
  assert.equal(down(), true);
});
