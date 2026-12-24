import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import ts from "typescript";
import * as THREE from "three";
import { seedRng } from "../../engine/rng.ts";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { bossTune } from "../../data/bosstune.ts";
import { ITEMS } from "../../data/items.ts";
import { TROPHY_IDS } from "../../data/renown.ts";
import { BEASTS } from "../../data/codex.ts";
import type { BossEnv } from "../bossapi";
import type { PlayerState } from "../env";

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
    if (url.endsWith("/mobs.ts")) return {
      ...result, format: "module",
      source: ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext } }).outputText,
    };
    if (url.endsWith("/gobkit.ts")) return {
      ...result, format: "module",
      source: stripTypeScriptTypes(source.replace("const p = shared()", "return Promise.reject(new Error('No WebGL in Node')); const p = shared()")),
    };
    return result;
  },
});
const { Bram, LEAD, ROAD, roadStops, wayOut } = await import("./bram.ts").finally(() => hooks.deregister());
const { BLOW, LUNGE } = await import("./bram-toll.ts");
const { WAKES, holdOf } = await import("./bram-bonds.ts");

/**
 * Bram, Warden of the Giant Forest — driven through the public Boss surface with a
 * minimal fake BossEnv. The rng is seeded so attack choices are deterministic.
 */

type Call = { kind: string; [k: string]: unknown };

function makeWorld(foeAt: { x: number; z: number }, party = 1) {
  const calls: Call[] = [];
  const foe = { x: foeAt.x, z: foeAt.z, zone: "over", dead: false } as unknown as PlayerState;
  const foes = [foe];
  const decals = {
    get: () => ({
      show: (shape: number, x: number, y: number, z: number, yaw: number, len: number, k: number, o: unknown) => {
        calls.push({ kind: "decal", shape, x, y, z, yaw, len, k, o });
      },
    }),
    release: () => {},
  };
  const audio = {
    swing: () => {}, charge: () => {}, thud: () => {}, block: () => {}, dodge: () => {},
    parry: () => {}, growl: () => {}, bell: () => {}, clack: () => {}, death: () => {}, shriek: () => {},
  };
  const parent = new THREE.Group();
  const env = {
    time: 0,
    player: foe,
    players: () => foes,
    party: () => party,
    parent: () => parent,
    heard: () => true,
    audio,
    speak: (text: string) => calls.push({ kind: "speak", text }),
    say: (text: string) => calls.push({ kind: "say", text }),
    hazard: (target: PlayerState, h: unknown) => calls.push({ kind: "hazard", target, h }),
    decals,
    hurt: (q: PlayerState, dmg: number, x: number, z: number, o: unknown) => calls.push({ kind: "hurt", q, dmg, x, z, o }),
    floater: (text: string, x: number, y: number, z: number, k: string) => calls.push({ kind: "floater", text, x, y, z, k }),
    sparks: { burst: () => {}, emit: () => {} },
    dust: { burst: () => {}, emit: () => {} },
    flashes: { ring: () => {}, arc: () => {} },
    shake: () => {},
    col: { resolve: (x: number, z: number) => ({ x, z }) },
    groundAt: () => 0,
    blocked: () => false,
    combat: () => {},
  };
  const bram = new Bram(env as unknown as BossEnv, parent);
  return { bram, foe, foes, env, calls, parent };
}

/** Advance the world `n` steps of `dt`, returning every state the boss was in. */
function step(world: ReturnType<typeof makeWorld>, n: number, dt = 0.1): string[] {
  const seen: string[] = [];
  for (let i = 0; i < n; i++) {
    world.env.time += dt;
    world.bram.update(dt, true);
    seen.push(world.bram.st);
  }
  return seen;
}

const arcOf = (w: ReturnType<typeof makeWorld>) => w.parent.children.find((o) => o.name === "bram-arc") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

function toStalk(world: ReturnType<typeof makeWorld>) {
  world.bram.startIntro();
  const seen = untilStalk(world);
  assert.ok(seen.includes("stalk"), "boss reaches stalk, saw: " + [...new Set(seen)].join(","));
  assert.equal(world.bram.st, "stalk");
  return seen;
}

/** Step until the boss is stalking again (it may finish a combo first). */
function untilStalk(world: ReturnType<typeof makeWorld>, max = 100): string[] {
  const seen: string[] = [];
  for (let i = 0; i < max; i++) {
    world.env.time += 0.1;
    world.bram.update(0.1, true);
    seen.push(world.bram.st);
    if (world.bram.st === "stalk") break;
  }
  assert.equal(world.bram.st, "stalk", "boss returns to stalk, saw: " + [...new Set(seen)].join(","));
  return seen;
}

test("bram def: early boss in the Giant Forest, maul reward, once-only flag", () => {
  const def = BOSSES.bram;
  assert.ok(def, "BOSSES.bram exists");
  assert.equal(def.zone, "over");
  assert.equal(def.x, 40);
  assert.equal(def.z, 114);
  assert.equal(def.hp, 600);
  assert.equal(def.flag, "bram");
  assert.deepEqual(def.rewards, [["wpn_bram_maul", 1], ["mat_bram_heartwood", 1]]);
  // the flag is unique across bosses, so the kill is recorded once
  const flags = Object.values(BOSSES).map((b) => b.flag);
  assert.equal(new Set(flags).size, flags.length, "boss flags are unique");
  // the reward is a real unique weapon
  const maul = ITEMS["wpn_bram_maul"];
  assert.ok(maul, "wpn_bram_maul exists");
  assert.equal(maul.kind, "weapon");
  assert.equal(maul.rarity, "unique");
  assert.equal(maul.soulbound, true);
  // health scales with the party, never times four
  assert.equal(bossHp(def, 1), 600);
  assert.equal(bossHp(def, 4), Math.round(600 * (1 + 0.6 * 3)));
  assert.ok(bossHp(def, 4) < 600 * 4);
  // a trophy and a codex entry keep the boss lists in sync
  assert.ok(TROPHY_IDS.includes("bram"));
  assert.deepEqual([...TROPHY_IDS].sort(), Object.keys(BOSSES).sort());
  assert.ok(BEASTS["boss_bram"]?.boss, "codex has boss_bram");
  // his pressure attack is his own: roots under the nearest fighter
  const tune = bossTune("bram", 1)!;
  assert.ok(tune);
  assert.equal(tune.press.pattern, "near");
  assert.equal(tune.press.from, 2);
});

test("phase transition: enrage at half health, exactly once", () => {
  seedRng(11);
  try {
    const world = makeWorld({ x: 41, z: 116.5 });
    toStalk(world);
    assert.equal(world.bram.phaseN, 1);
    assert.equal(world.bram.enraged, false);
    // still above half: no enrage
    world.bram.netHit(301, 41, 116.5, false, false);
    step(world, 10);
    assert.equal(world.bram.phaseN, 1);
    assert.equal(world.bram.enraged, false);
    // at half: the forest rages, once
    world.bram.netHit(300, 41, 116.5, false, false);
    const seen: string[] = [];
    for (let i = 0; i < 40 && !seen.includes("enrage"); i++) seen.push(...step(world, 1));
    assert.ok(seen.includes("enrage"), "enrage starts at half health, saw: " + [...new Set(seen)].join(","));
    assert.equal(world.bram.phaseN, 2);
    assert.equal(world.bram.enraged, true);
    // back to stalking, still phase two
    const back = step(world, 40);
    assert.ok(back.includes("stalk"));
    assert.equal(world.bram.phaseN, 2);
    // a second crossing does not re-enrage (with poise off: with it on, a fifth of his health starts the heartwood phase, tested below)
    withFlagsOff(["poise"], () => {
      untilStalk(world);
      world.bram.netHit(100, 41, 116.5, false, false);
      const after = step(world, 30);
      assert.ok(!after.includes("enrage"), "enrage fires exactly once");
      assert.equal(world.bram.phaseN, 2);
    });
  } finally {
    seedRng(null);
  }
});

test("attacks: combo tells land, charge only at range, leap only in phase two", () => {
  seedRng(11);
  try {
    // close foe, phase one: tell -> swing hits, never a charge or a leap
    const close = makeWorld({ x: 41, z: 116.5 });
    toStalk(close);
    const seen = step(close, 200);
    assert.ok(seen.includes("tell"), "a close foe draws a tell");
    assert.ok(seen.includes("swing"), "the tell becomes a swing");
    const hits = close.calls.filter((c) => c.kind === "hurt");
    assert.ok(hits.length > 0, "the swing lands on the foe in the arc");
    assert.ok(hits.every((c) => c.q === close.foe), "swings hit the foe, nobody else");
    assert.ok(!seen.includes("chargetell") && !seen.includes("charge"), "no charge at close range");
    assert.ok(!seen.includes("leaptell") && !seen.includes("leap"), "no leap in phase one");
    // a foe at 9 m draws the charge (it may already have charged during the intro
    // walk-in, when the boss first held the range — count those states too)
    const mid = makeWorld({ x: 49, z: 116.5 });
    const walkIn = toStalk(mid);
    assert.deepEqual([...new Set(walkIn)], ["intro", "leaptell", "leap", "slam", "recover", "stalk"], "he opens with the bell, whoever it is and wherever they stand");
    mid.foe.x = mid.bram.x - 9; // and you have run from it
    const midSeen = step(mid, 300);
    assert.ok(walkIn.includes("chargetell") || midSeen.includes("chargetell"), "a foe at 9 m draws a charge, saw: " + [...new Set([...walkIn, ...midSeen])].join(","));
    assert.ok(walkIn.includes("charge") || midSeen.includes("charge"), "the charge runs");
    // phase two unlocks the leap: the leap is chosen from range, so prove its mechanics
    // by handing a phase-two boss a leap snapshot, and prove the ranged decision
    // engages live (charge or leap) once the boss holds the range
    const leapW = makeWorld({ x: 49, z: 116.5 });
    toStalk(leapW); // the slam he opens with is over
    leapW.foe.x = leapW.bram.x - 9;
    leapW.bram.netHit(300, 49, 116.5, false, false);
    const rageIn = step(leapW, 40);
    assert.ok(rageIn.includes("enrage"), "phase two begins");
    assert.ok(rageIn.includes("stalk"), "the boss stalks again after the enrage");
    const ranged = step(leapW, 200);
    const rangedAll = [...rageIn, ...ranged];
    assert.ok(rangedAll.includes("chargetell") || rangedAll.includes("leaptell"), "phase two uses a ranged attack from range, saw: " + [...new Set(rangedAll)].join(","));
    // the charge is a gap-closer: after it lands the boss is in close combat, so the
    // ranged window is the enrage-to-first-decision stretch counted above
    const snapW = makeWorld({ x: 49, z: 116.5 });
    toStalk(snapW);
    snapW.bram.netHit(300, 49, 116.5, false, false);
    step(snapW, 40);
    const snap = snapW.bram.snap();
    const leaping = makeWorld({ x: 49, z: 116.5 });
    leaping.bram.applySnap({ ...snap, s: 7, t: 0.2, d: 0.3, tx: 49, tz: 116.5, ph: 2, eg: 1, hp: 300 });
    assert.equal(leaping.bram.st, "leaptell");
    const flight = step(leaping, 40);
    assert.ok(flight.includes("leap"), "the leap runs, saw: " + [...new Set(flight)].join(","));
    assert.ok(flight.includes("slam"), "the leap ends in a slam");
    const slamHits = leaping.calls.filter((c) => c.kind === "hurt" && c.q === leaping.foe);
    assert.ok(slamHits.length > 0, "the slam lands on the foe under the landing circle");
    assert.equal(slamHits[0].dmg, 32, "slam damage 28 x phase tuning 1.15");
  } finally {
    seedRng(null);
  }
});

test("Bram telegraphs the opening and follow-up swings, and their hits still offer a parry", () => {
  const w = makeWorld({ x: 40, z: 114 });
  for (let i = 0; i < 400 && w.bram.st !== "tell"; i++) {
    if (!i) w.bram.startIntro();
    step(w, 1, 0.025);
  }
  w.calls.length = 0; // (the bell he opened with)
  assert.equal(w.bram.st, "tell");
  assert.equal(w.bram.dur, 0.8);
  const arc = arcOf(w);
  assert.ok(arc.visible && Math.cos(arc.rotation.y - w.bram.yaw) > 0.999, "painted the way he will swing");
  const inks = [...arc.material.fragmentShader.matchAll(/mix\(vec3\(([\d.]+), ([\d.]+), [\d.]+\), vec3\(([\d.]+), ([\d.]+), [\d.]+\), clamp/g)][0].slice(1).map(Number);
  assert.ok(inks[0] > 2 * inks[1] && inks[2] > 2 * inks[3], "the tell is red, as the coach teaches, not green on grass");
  assert.equal(w.calls.filter((c) => c.kind === "hurt").length, 0);
  for (let i = 0; i < 60 && w.bram.comboI === 0; i++) step(w, 1, 0.025);
  assert.equal(w.bram.st, "tell");
  assert.equal(w.bram.dur, 0.65);
  const response = w.calls.find((c) => c.kind === "hurt")?.o as { parryable?: boolean; source: { stagger: (s: number) => void }; unblockable?: boolean };
  assert.equal(response.parryable, true);
  assert.notEqual(response.unblockable, true);
  response.source.stagger(1.3);
  assert.equal(w.bram.st, "stagger");
});

test("the charge lane covers the damage radius on either side and past the endpoint", () => {
  for (const offset of [-1.61, -1.55, 1.55, 1.61]) {
    const w = makeWorld({ x: 40 + offset, z: 110 });
    // Start after tracking locks, facing due south along the negative Z axis.
    w.bram.applySnap({ ...w.bram.snap(), s: 5, t: 0.2, d: 0.9, yw: Math.PI });
    step(w, 1, 1 / 60);
    const lane = w.parent.children.find((o) => o.name === "bram-lane") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    assert.ok(lane.visible && lane.material.uniforms.uFixed.value === 1);
    assert.ok(lane.material.fragmentShader.includes("W = 1.60, L = 12.60;"), "painted as wide and as long as it strikes");
    lane.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(lane);
    assert.ok(Math.abs(box.min.z - (w.bram.z - 12.6)) < 0.01 && box.max.z <= w.bram.z + 0.01, "the way he will run");
    assert.ok(box.min.x < w.bram.x - 1.85 && box.max.x > w.bram.x + 1.85, "with its safe lines beside it");
    step(w, 40, 1 / 60);
    assert.equal(w.calls.filter(c => c.kind === "hurt").length, Math.abs(offset) < 1.6 ? 1 : 0);
  }
});

test("Bram stops tracking before a leap lands and leaves a punish window", () => {
  const w = makeWorld({ x: 46, z: 116.5 });
  w.bram.applySnap({ ...w.bram.snap(), s: 7, d: 0.8, t: 0.8, tx: 44, tz: 116.5, ph: 2, eg: 1, hp: 280 });
  step(w, 1);
  assert.ok(w.bram.tx > 44, "the early tell tracks the target");
  step(w, 3);
  const locked = w.bram.tx;
  w.foe.x = 49;
  step(w, 1);
  assert.equal(w.bram.tx, locked);
  const seen: string[] = [];
  for (let i = 0; i < 20 && w.bram.st !== "recover"; i++) seen.push(...step(w, 1));
  assert.ok(seen.includes("slam"));
  assert.equal(w.bram.dur, 0.9);
  assert.equal(w.calls.filter((c) => c.kind === "hurt").length, 0, "moving out of the locked circle avoids impact");
});

test("the bell slam: the ring lies still from the second stroke, to its edge it strikes, and past the gap it does not; a friend sees the same", async () => {
  const { LEAP, TOLL } = await import("./bram-toll.ts");
  const ringOf = (w: ReturnType<typeof makeWorld>) => w.parent.children.find((o) => o.name === "bram-toll-ring") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  for (const [off, hits] of [[TOLL.r - 0.05, 1], [TOLL.safe, 0]] as const) {
    const w = makeWorld({ x: 44, z: 116.5 }), peer = makeWorld({ x: 47, z: 110 });
    w.bram.applySnap({ ...w.bram.snap(), s: 7, d: LEAP.tell, t: LEAP.tell, tx: 44, tz: 116.5, ph: 2, eg: 1, hp: 280 });
    peer.bram.setPuppet(true);
    let fixedAt: { x: number; z: number } | null = null, last = 0;
    for (let i = 0; i < 140 && w.bram.st !== "recover"; i++) {
      step(w, 1, 1 / 60);
      peer.bram.applySnap(w.bram.snap());
      step(peer, 1, 1 / 60);
      const mine = ringOf(w), theirs = ringOf(peer);
      assert.equal(theirs.visible, mine.visible);
      if (!mine.visible) continue;
      assert.ok(Math.hypot(theirs.position.x - mine.position.x, theirs.position.z - mine.position.z) < 0.03, "in the same place");
      const at = mine.material.uniforms.uAt.value;
      assert.ok(Math.abs(theirs.material.uniforms.uAt.value - at) < 0.03, "and as far along");
      assert.ok(at >= last);
      last = at;
      if (!mine.material.uniforms.uFixed.value) continue;
      fixedAt ??= { x: mine.position.x, z: mine.position.z };
      assert.deepEqual({ x: mine.position.x, z: mine.position.z }, fixedAt, "it no longer follows");
      w.foe.x = fixedAt.x + off;
      w.foe.z = fixedAt.z;
    }
    assert.ok(fixedAt && last > 0.95, "full as he lands");
    assert.equal(w.calls.filter((c) => c.kind === "hurt").length, hits);
    assert.equal(ringOf(w).visible, false);
    w.bram.dispose();
    assert.equal(ringOf(w), undefined, "nothing of it is left behind");
  }
});

test("he always opens with the bell: the same slow ring in every fight, out of it at a walk, lighter than the rest, and then he is winded; a friend sees the same", async () => {
  const { OPENS, TOLL, opened, FIXED } = await import("./bram-toll.ts");
  let last = 0;
  for (let left = OPENS.tell; left > 0; left -= 0.01) { const at = opened(false, left); assert.ok(at >= last && at <= 1 && at > 0 && (at >= FIXED) === (left <= OPENS.lock)); last = at; }
  assert.ok(Math.abs(opened(true, 0.45) - opened(false, 0)) < 1e-9 && opened(true, 0) === 1);
  const ringOf = (w: ReturnType<typeof makeWorld>) => w.parent.children.find((o) => o.name === "bram-toll-ring") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  for (let seed = 1; seed <= 6; seed++) for (const go of [false, true]) {
    seedRng(seed);
    const w = makeWorld({ x: 33, z: 112 }), peer = makeWorld({ x: 47, z: 110 });
    peer.bram.setPuppet(true);
    w.bram.startIntro();
    let still = 0, from = 0, winded = 0;
    for (let i = 0; i < 900 && w.bram.st !== "stalk"; i++) {
      step(w, 1, 1 / 60);
      peer.bram.applySnap(w.bram.snap());
      step(peer, 1, 1 / 60);
      const u = ringOf(w).material.uniforms, their = ringOf(peer).material.uniforms;
      assert.equal(ringOf(peer).visible, ringOf(w).visible);
      if (ringOf(w).visible) {
        assert.ok(Math.abs(their.uAt.value - u.uAt.value) < 0.03);
        if (u.uFixed.value) {
          if (!still++) from = w.foe.x;
          if (go && still > 24) w.foe.x -= 3.2 / 60; // four tenths of a second to see it, then a walk: a player's own is quicker
        }
      }
      if (w.bram.st === "recover") winded += 1 / 60;
    }
    assert.ok(still > 90, "it lies still for a second and a half");
    if (go) assert.ok(from - w.foe.x > TOLL.r);
    const hits = w.calls.filter((c) => c.kind === "hurt");
    assert.equal(hits.length, go ? 0 : 1);
    if (!go) assert.ok((hits[0].dmg as number) <= 21, "a lesson and not a beating");
    assert.ok(winded > 1.4, "and time to answer it");
    assert.ok(w.calls.some((c) => c.kind === "floater" && /Out of the ring/.test(c.text as string)));
    seedRng(null);
  }
});

test("why he comes: told once at the castle's step and once by his ground, only while Cookie is beaten and he is not", () => {
  const visit = (cookie: boolean, bram: boolean) => {
    const w = makeWorld({ x: 0, z: 158 });
    (w.env as unknown as { flag: (f: string) => boolean }).flag = (f) => (f === "cookie" ? cookie : f === "bram" && bram);
    step(w, 60); step(w, 60);
    Object.assign(w.foe, { x: 24, z: 110 });
    step(w, 120);
    return w;
  };
  const said = (w: ReturnType<typeof makeWorld>, kind: string) => w.calls.filter((c) => c.kind === kind).map((c) => c.text as string);
  const w = visit(true, false);
  assert.equal(said(w, "say").length, 2);
  assert.match(said(w, "say")[0], /Cookie's music has stopped/);
  assert.match(said(w, "say")[1], /Warden/);
  assert.equal(w.bram.st, "dormant", "he waits for you all the same");
  w.bram.startIntro();
  assert.match(said(w, "speak")[0], /You stopped the music/);
  for (const [c, b] of [[false, false], [true, true]] as const) {
    const q = visit(c, b);
    assert.deepEqual(said(q, "say"), []);
    q.bram.startIntro();
    assert.match(said(q, "speak")[0], /old wood/);
  }
});

test("his roots: about him asleep, torn off as he wakes, gone in the fight, and open in flower where he lies, at once for whoever comes later", () => {
  const asleep = holdOf(-1, -1, true, 0.3)!, quiet = holdOf(-1, -1, false, 0.3)!;
  assert.ok(asleep.pull > 0.3 && quiet.pull === 0 && asleep.open < 0.1);
  let open = 0;
  for (let t = 0; t < WAKES.long; t += 0.02) { const h = holdOf(t, -1, true, 0); if (h) { assert.ok(h.open >= open); open = h.open; } }
  assert.equal(open, 1);
  assert.equal(holdOf(WAKES.long, -1, true, 0), null, "nothing underfoot in the fight");
  assert.equal(holdOf(99, 0.5, false, 0), null, "he falls first");
  assert.deepEqual([holdOf(99, 99, false, 0)!.open, holdOf(99, 99, false, 0)!.bloom, holdOf(99, 99, false, 0)!.depth], [1, 1, 0]);
});

test("beaten, his bell hangs over his road: rung as it goes up, and once for each time you come in under it; later it is told of, and a rematch takes it down", async () => {
  const { DOOR } = await import("../../world/warden-line.ts");
  const w = makeWorld({ x: 40, z: 112 });
  let rung = 0;
  (w.env.audio as unknown as { bell: () => void }).bell = () => { rung++; };
  w.bram.setDead();
  step(w, 20);
  const before = rung;
  Object.assign(w.foe, { x: DOOR.x, z: DOOR.z });
  step(w, 30);
  assert.equal(rung - before, 1, "once, however long you stand there");
  assert.equal(w.calls.filter((c) => c.kind === "say" && /Bram's bell/.test(c.text as string)).length, 1);
  Object.assign(w.foe, { x: 40, z: 112 }); step(w, 5);
  Object.assign(w.foe, { x: DOOR.x, z: DOOR.z }); step(w, 5);
  assert.equal(rung - before, 2);
  w.bram.reset();
  step(w, 5);
  assert.equal(rung - before, 2, "he has it back");
});

test("the roots and the bell take turns: never two circles on the ground at once", () => {
  let leaps = 0, roots = 0;
  for (let seed = 1; seed <= 6; seed++) {
    seedRng(seed);
    const w = makeWorld({ x: 46, z: 116.5 });
    w.bram.applySnap({ ...w.bram.snap(), s: 2, t: 0, d: 1, ph: 2, eg: 1, hp: 280 });
    let struck = -1;
    for (let i = 0, was = ""; i < 3600; i++) {
      w.foe.x = w.bram.x > 40 ? w.bram.x - 6 : w.bram.x + 6;
      const n = w.calls.length;
      step(w, 1, 1 / 60);
      const under = w.bram.st === "leaptell" || w.bram.st === "leap";
      for (const c of w.calls.slice(n)) if (c.kind === "hazard") {
        roots++;
        assert.ok(!under, "no roots under the ring");
        struck = w.env.time + (c.h as { t: number }).t;
      }
      if (under && was !== "leaptell" && was !== "leap") { leaps++; assert.ok(w.env.time >= struck - 0.05, "no ring over the roots"); }
      was = w.bram.st;
    }
  }
  seedRng(null);
  assert.ok(leaps > 5 && roots > 5, `both still come: ${leaps} leaps, ${roots} roots`);
});

test("the maul: the painted arc is as far as the blow reaches, the step he takes with it included", () => {
  for (const [cb, blow] of [[0, BLOW.first], [1, BLOW.last]] as const) {
    const struck = (far: number, off: number) => {
      const w = makeWorld({ x: 40, z: 114 });
      w.bram.applySnap({ ...w.bram.snap(), s: 3, t: 0.2, d: 0.8, cb, x: 40, z: 114, yw: 0 }); // turned already: he only swings now
      w.foe.x = 40 + Math.sin(off) * far; w.foe.z = 114 + Math.cos(off) * far;
      step(w, 1, 1 / 60);
      const painted = arcOf(w).material.uniforms.uBlow.value;
      assert.deepEqual([painted.x, painted.y], [blow.r, blow.half]);
      for (let i = 0; i < 60 && w.bram.st !== "swing"; i++) step(w, 1, 1 / 60);
      assert.ok(!arcOf(w).visible, "gone as the blow falls");
      for (let i = 0; i < 40 && w.bram.st === "swing"; i++) step(w, 1, 1 / 60);
      return w.calls.some((c) => c.kind === "hurt" && c.q === w.foe);
    };
    assert.ok(struck(blow.r + LUNGE - 0.12, 0), "red to the end of his step");
    assert.ok(!struck(blow.r + LUNGE + 0.12, 0), "and no further");
    assert.ok(struck(2, blow.half - 0.08) && !struck(2, blow.half + 0.12), "and to its sides");
  }
});

test("the charge: a stone that stops him at once leaves no more of an opening than before, and he always gets up", () => {
  const w = makeWorld({ x: 46, z: 116.5 });
  (w.env.col as { resolve: (x: number, z: number) => { x: number; z: number } }).resolve = (x, z) => ({ x: Math.min(x, 41), z });
  w.bram.applySnap({ ...w.bram.snap(), s: 5, t: 0.1, d: 1.25, x: 40, z: 114, yw: Math.PI / 2 });
  for (let i = 0; i < 30 && w.bram.st !== "recover"; i++) step(w, 1, 1 / 60);
  assert.equal(w.bram.st, "recover");
  assert.ok(w.bram.dur >= 0.7 && w.bram.dur < 0.8, "cut short after a metre: " + w.bram.dur);
  const down = w.bram.dur;
  let t = 0;
  for (; t < 2 && w.bram.st === "recover"; t += 1 / 60) step(w, 1, 1 / 60);
  assert.ok(w.bram.st !== "recover" && Math.abs(t - down) < 0.05);
});

test("the charge: the lane turns with you, then not at all, and a friend sees it lie the same way", () => {
  const w = makeWorld({ x: 46, z: 116.5 }), peer = makeWorld({ x: 47, z: 110 });
  const laneOf = (q: ReturnType<typeof makeWorld>) => q.parent.children.find((o) => o.name === "bram-lane") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  w.bram.applySnap({ ...w.bram.snap(), s: 5, t: 1.25, d: 1.25, yw: Math.PI / 2 });
  peer.bram.setPuppet(true);
  let fixed: number | null = null, turned = false;
  const from = laneOf(w).rotation.y;
  for (let i = 0; i < 80 && w.bram.st === "chargetell"; i++) {
    w.foe.z += 0.05;
    step(w, 1, 1 / 60);
    peer.bram.applySnap(w.bram.snap());
    step(peer, 1, 1 / 60);
    const mine = laneOf(w);
    if (!mine.visible) break;
    if (!mine.material.uniforms.uFixed.value) { turned ||= mine.rotation.y !== from; continue; }
    fixed ??= mine.rotation.y;
    assert.equal(mine.rotation.y, fixed, "it no longer turns");
    if (w.bram.t < 0.3) assert.ok(Math.abs(laneOf(peer).rotation.y - fixed) < 0.03 && laneOf(peer).material.uniforms.uFixed.value === 1);
  }
  assert.ok(turned && fixed !== null && w.bram.st === "charge");
  const lies = laneOf(w).position.clone();
  let ran = 0;
  for (let i = 0; i < 60 && w.bram.st === "charge"; i++) {
    assert.ok(laneOf(w).visible && laneOf(w).position.equals(lies) && laneOf(w).rotation.y === fixed, "it stays where it lies while he runs it");
    step(w, 1, 1 / 60); ran++;
    peer.bram.applySnap(w.bram.snap()); step(peer, 1, 1 / 60);
  }
  assert.equal(w.bram.st, "recover");
  assert.ok(ran >= 29 && ran <= 32 && w.bram.dur === 1.7, "half a second's run, then long enough winded to run back to him: " + w.bram.dur);
  assert.ok(Math.abs(peer.bram.dur - w.bram.dur) < 0.01, "and a friend sees him down as long");
  assert.ok(!laneOf(w).visible && !laneOf(peer).visible, "and is gone when he stops");
  for (const q of [w, peer]) assert.equal(q.calls.filter((c) => c.kind === "floater" && c.text === "Winded!").length, 1, "both are told once that he is spent");
  w.bram.dispose();
  assert.equal(laneOf(w), undefined);
});

test("phase-two reinforcements spawn once, mirror on puppets, and retire on handoff, death and reset", () => {
  for (const [party, n] of [[1, 1], [2, 1], [3, 2], [4, 2]]) {
    const w = makeWorld({ x: 40, z: 114 }, party);
    w.bram.startIntro();
    for (let i = 0; i < 400 && w.bram.st !== "tell"; i++) step(w, 1, 0.025);
    assert.equal(w.bram.st, "tell");
    w.bram.netHit(300, w.foe.x, w.foe.z, false, false);
    step(w, 1, 0.025);
    assert.equal(w.bram.st, "tell");
    assert.equal(w.bram.adds.length, 0);
    const seen: string[] = [];
    for (let i = 0; i < 150 && !seen.includes("enrage"); i++) seen.push(...step(w, 1, 0.025));
    assert.equal(w.bram.st, "enrage");
    assert.equal(w.bram.adds.length, n);
    const originalKeys = w.bram.adds.map((m) => m.key);
    assert.ok(w.bram.adds.every((m) => m.kind === "goblin" && !m.puppet && !m.respawns));

    const peer = makeWorld(w.foe);
    peer.bram.setPuppet(true);
    peer.bram.applySnap(w.bram.snap());
    const mirrors = [...peer.bram.adds];
    peer.bram.applySnap(w.bram.snap());
    assert.deepEqual(peer.bram.adds, mirrors);
    assert.deepEqual(mirrors.map((m) => m.key), originalKeys);
    assert.ok(mirrors.every((m) => m.puppet));
    peer.bram.setPuppet(false);
    assert.ok(mirrors.every((m) => !m.rig.group.parent));
    step(peer, 30);
    assert.equal(peer.bram.adds.length, 0, "the new runner does not summon again");

    step(w, 23);
    assert.deepEqual(w.bram.adds.map((m) => m.key), originalKeys);
    const snapshot = w.bram.snap();
    const actors = [...w.bram.adds];
    w.bram.netHit(0, w.foe.x, w.foe.z, false, false);
    assert.equal(w.bram.adds.length, 0);
    assert.ok(actors.every((m) => !m.rig.group.parent));
    peer.bram.setPuppet(true);
    peer.bram.applySnap(snapshot);
    const restored = [...peer.bram.adds];
    peer.bram.reset();
    assert.equal(peer.bram.adds.length, 0);
    assert.ok(restored.every((m) => !m.rig.group.parent));
  }
});

test("Bram mirrors only his own wave and accepts pre-wave runner snapshots", () => {
  const w = makeWorld({ x: 40, z: 114 });
  w.bram.startIntro();
  for (let i = 0; i < 200 && w.bram.st !== "tell"; i++) step(w, 1, 0.025);
  w.bram.netHit(290, w.foe.x, w.foe.z, false, false);
  for (let i = 0; i < 300 && !w.bram.adds.length; i++) step(w, 1, 0.025);
  const { adds, ...legacy } = w.bram.snap();
  assert.ok(adds?.length);
  const peer = makeWorld(w.foe);
  peer.bram.setPuppet(true);
  const add = adds[0];
  peer.bram.applySnap({ ...legacy, adds: [["unrelated", ...add.slice(1)], add] });
  assert.deepEqual(peer.bram.adds.map(m => m.key), [add[0]]);
  const mirror = peer.bram.adds[0];
  peer.bram.applySnap(legacy);
  assert.equal(peer.bram.adds.length, 0);
  assert.equal(mirror.rig.group.parent, null);
  peer.bram.setPuppet(false);
  step(peer, 5);
  assert.equal(peer.bram.phaseN, 2);
  assert.equal(peer.bram.adds.length, 0);
});

test("death happens once: a second killing blow does not restart the dying", () => {
  seedRng(11);
  try {
    const world = makeWorld({ x: 41, z: 116.5 });
    toStalk(world);
    world.bram.netHit(0, 41, 116.5, false, false);
    assert.equal(world.bram.st, "dying");
    assert.equal(world.bram.hp, 0);
    step(world, 10); // 1 s into the 3.5 s dying
    assert.equal(world.bram.st, "dying");
    // a second killing blow while dying changes nothing
    world.bram.netHit(0, 41, 116.5, false, false);
    assert.equal(world.bram.st, "dying");
    const rest = step(world, 40);
    assert.ok(rest.includes("dead"), "the boss dies ~3.5 s after the killing blow");
    assert.equal(world.bram.hp, 0);
    // blows after death change nothing
    world.bram.netHit(0, 41, 116.5, false, false);
    assert.equal(world.bram.st, "dead");
    assert.equal(world.bram.hp, 0);
    assert.equal(world.bram.canTakeHit(), false);
  } finally {
    seedRng(null);
  }
});

test("snap round-trip: a fresh boss takes on the runner's fight", () => {
  seedRng(11);
  try {
    const world = makeWorld({ x: 41, z: 116.5 });
    toStalk(world);
    step(world, 30);
    const snap = world.bram.snap();
    const other = makeWorld({ x: 41, z: 116.5 });
    other.bram.applySnap(snap);
    assert.equal(other.bram.st, world.bram.st);
    assert.equal(other.bram.hp, world.bram.hp);
    assert.equal(other.bram.phaseN, world.bram.phaseN);
    assert.equal(other.bram.x, snap.x);
    assert.equal(other.bram.z, snap.z);
    assert.equal(other.bram.yaw, snap.yw);
    assert.equal(other.bram.comboI, snap.cb);
    // a puppet applies the same snapshot without throwing
    const puppet = makeWorld({ x: 41, z: 116.5 });
    puppet.bram.setPuppet(true);
    puppet.bram.applySnap(snap);
    assert.equal(puppet.bram.st, world.bram.st);
    assert.equal(puppet.bram.hp, world.bram.hp);
  } finally {
    seedRng(null);
  }
});

/** A localStorage with the given veyrmarch.ff flags turned off ("0"), for the length of `fn`: poise is on by default since it was accepted. */
function withFlagsOff<T>(off: string[], fn: () => T): T {
  const g = globalThis as unknown as { localStorage?: unknown };
  const old = g.localStorage;
  g.localStorage = { getItem: (k: string) => (off.some((n) => k === `veyrmarch.ff.${n}`) ? "0" : null) };
  try {
    return fn();
  } finally {
    g.localStorage = old;
  }
}

/** A localStorage with the given veyrmarch.ff flags on, for the length of `fn`. */
function withFlags<T>(on: string[], fn: () => T): T {
  const g = globalThis as unknown as { localStorage?: unknown };
  const old = g.localStorage;
  g.localStorage = { getItem: (k: string) => (on.some((n) => k === `veyrmarch.ff.${n}`) ? "1" : null) };
  try {
    return fn();
  } finally {
    g.localStorage = old;
  }
}

test("heartwood phase (ff.poise): a third phase at a fifth of his health, once; the flag off keeps two", () => {
  seedRng(11);
  try {
    withFlagsOff(["poise"], () => {
      const off = makeWorld({ x: 41, z: 116.5 });
      toStalk(off);
      off.bram.netHit(100, 41, 116.5, false, false);
      step(off, 40);
      assert.equal(off.bram.phaseN, 2, "flag off: still phase two");
    });
    withFlags(["poise"], () => {
      const world = makeWorld({ x: 41, z: 116.5 });
      toStalk(world);
      world.bram.netHit(300, 41, 116.5, false, false);
      step(world, 40);
      assert.equal(world.bram.phaseN, 2);
      untilStalk(world);
      world.bram.netHit(110, 41, 116.5, false, false);
      const seen = step(world, 5);
      assert.ok(seen.includes("enrage"), "the heartwood splits");
      assert.equal(world.bram.phaseN, 3);
      assert.equal(world.bram.phaseNames[3], "The heartwood splits");
      step(world, 40);
      assert.equal(world.bram.phaseN, 3, "never back to two");
      const sn = world.bram.snap() as { ph: number };
      assert.equal(sn.ph, 3);
    });
  } finally {
    seedRng(null);
  }
});

test("the heartwood phase waits for the attack on the ground: a tell is never wiped by crossing a fifth of his health", () => {
  seedRng(11);
  try {
    withFlags(["poise"], () => {
      const w = makeWorld({ x: 41, z: 116.5 });
      toStalk(w);
      w.bram.netHit(300, 41, 116.5, false, false);
      for (let i = 0; i < 200 && w.bram.phaseN < 2; i++) step(w, 1, 0.025);
      for (let i = 0; i < 400 && w.bram.st !== "tell"; i++) step(w, 1, 0.025);
      assert.equal(w.bram.st, "tell");
      w.bram.netHit(110, 41, 116.5, false, false);
      step(w, 1, 0.025);
      assert.equal(w.bram.st, "tell", "the blow he announced still comes");
      assert.equal(w.bram.phaseN, 2);
      const seen: string[] = [];
      for (let i = 0; i < 300 && w.bram.phaseN < 3; i++) seen.push(...step(w, 1, 0.025));
      assert.ok(seen.includes("swing"));
      assert.equal(w.bram.phaseN, 3, "then the heartwood splits");
    });
  } finally {
    seedRng(null);
  }
});

test("poise (ff.poise): heavy blows break the bar and stagger him, then he is immune; flag off never does", () => {
  seedRng(11);
  try {
    const hits = (world: ReturnType<typeof makeWorld>, n: number) => {
      for (let i = 0; i < n; i++) {
        world.env.time += 0.2;
        world.bram.netHit(590, 41, 116.5, true, false);
      }
    };
    withFlagsOff(["poise"], () => {
      const off = makeWorld({ x: 41, z: 116.5 });
      toStalk(off);
      hits(off, 12);
      assert.notEqual(off.bram.st, "stagger", "flag off: no poise break");
    });
    withFlags(["poise"], () => {
      const world = makeWorld({ x: 41, z: 116.5 });
      toStalk(world);
      let broke = -1;
      for (let i = 0; i < 12 && broke < 0; i++) {
        world.env.time += 0.2;
        world.bram.netHit(590, 41, 116.5, true, false);
        if (world.bram.st === "stagger") broke = i;
      }
      assert.ok(broke >= 3 && broke <= 8, "a handful of heavy blows, not one: " + broke);
      const seen = step(world, 40);
      assert.ok(seen.includes("stalk"), "he recovers");
      // immune for 8 s of boss time: the next heavy blows do not stagger him
      untilStalk(world);
      hits(world, 3);
      assert.notEqual(world.bram.st, "stagger", "shrugs it off right after");
    });
  } finally {
    seedRng(null);
  }
});

const onwardOf = (w: ReturnType<typeof makeWorld>) => w.parent.children.find((o) => o.name === "bram-onward") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
const said = (w: ReturnType<typeof makeWorld>, kind = "say") => w.calls.filter((c) => c.kind === kind).map((c) => String(c.text));

test("beaten, he leaves a way on: from wherever he fell, out under the door, to the miners' sign", async () => {
  const { DOOR, TRAIL } = await import("../../world/warden-line.ts");
  for (const [x, z] of [[40, 115.5], [47, 118], [33, 110], [44, 107], [31.5, 114]]) {
    const { long, pts } = wayOut(x, z), end = pts[pts.length - 1];
    assert.ok(Math.hypot(pts[0].x - x, pts[0].z - z) < 0.01 && Math.hypot(end.x - TRAIL.x, end.z - TRAIL.z) < 0.01);
    assert.ok(Math.min(...pts.map((p) => Math.hypot(p.x - DOOR.x, p.z - DOOR.z))) < 0.6, "through the door, not past it");
    assert.ok(long < 1.5 * Math.hypot(x - TRAIL.x, z - TRAIL.z) + 4, "and no long way round: " + long);
  }
});

test("beaten, the light runs out as he settles and the lift is told of once, to those who are there and nobody else", () => {
  const w = makeWorld({ x: 40, z: 111 }), far = makeWorld({ x: 4, z: 0 });
  for (const q of [w, far]) {
    toStalk(q);
    assert.ok(!onwardOf(q).visible, "not while he stands");
    q.bram.netHit(0, 40, 111, false, false);
    for (let i = 0; i < 80 && q.bram.st !== "dead"; i++) step(q, 1);
    assert.equal(q.bram.st, "dead");
  }
  step(w, 5); step(far, 5);
  const at = onwardOf(w).material.uniforms.uAt;
  assert.ok(onwardOf(w).visible && at.value > 0 && at.value < 0.5, "on its way out: " + at.value);
  step(w, 60); step(far, 60);
  assert.equal(at.value, 1);
  assert.ok(!onwardOf(far).visible && !said(far).length, "nothing for one who is far off");
  assert.equal(said(w).length, 1);
  assert.match(said(w)[0], /Lanternvein/);
  w.foe.x = 23; w.foe.z = 114;
  step(w, 30);
  assert.equal(said(w).length, 2);
  assert.match(said(w)[1], /Green Gate.*quarry/);
  assert.ok(![...said(w, "speak"), ...said(far, "speak")].some((t) => /Lanternvein/.test(t)), "never sent to the whole realm");
  const reds = [...onwardOf(w).material.fragmentShader.matchAll(/vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)/g)].map((m) => m.slice(1).map(Number));
  assert.ok(reds.length && reds.every(([r, g]) => g > 0.4 * r), "lamplight, not the red of a blow");
  w.bram.reset();
  step(w, 1);
  assert.ok(!onwardOf(w).visible, "called back, he has not been beaten");
  w.bram.dispose();
  assert.equal(onwardOf(w), undefined);
});

test("come upon later, the way on is already lit, and a friend's Bram lights it too", () => {
  const w = makeWorld({ x: 40, z: 111 });
  w.bram.setDead(); step(w, 1);
  assert.ok(onwardOf(w).visible && onwardOf(w).material.uniforms.uAt.value === 1);
  step(w, 40);
  assert.equal(said(w).length, 0, "old news is not told");
  const a = makeWorld({ x: 40, z: 111 }), b = makeWorld({ x: 41, z: 111 });
  toStalk(a); b.bram.setPuppet(true); b.bram.applySnap(a.bram.snap());
  a.bram.netHit(0, 40, 111, false, false);
  for (let i = 0; i < 80; i++) { step(a, 1); b.bram.applySnap(a.bram.snap()); step(b, 1); }
  assert.ok(onwardOf(b).visible && onwardOf(b).material.uniforms.uAt.value === 1);
  assert.equal(said(b).length, 1);
});

test("the miners' signs keep to the road from his glade to the Green Gate, each in sight of the last, none on a bridge", async () => {
  const { BRIDGE, CREEK, GATE, PATH_EAST, PATH_MAIN } = await import("../../world/layout.ts");
  const { TRAIL } = await import("../../world/warden-line.ts");
  const off = (x: number, z: number, line: [number, number][]) => Math.min(...line.map(([a, b]) => Math.hypot(a - x, b - z)));
  let last: { x: number; z: number } = TRAIL;
  for (const p of roadStops) {
    assert.ok(Math.min(off(p.x, p.z, PATH_MAIN), off(p.x, p.z, PATH_EAST)) < 3.5, JSON.stringify(p));
    assert.ok(Math.hypot(p.x - last.x, p.z - last.z) < 27, "too far from the last: " + JSON.stringify(p));
    assert.ok(off(p.x, p.z, CREEK) > 5 && Math.abs(p.x - BRIDGE.x) > 10, "clear of the water: " + JSON.stringify(p));
    last = p;
  }
  assert.ok(Math.hypot(last.x - GATE.x, last.z - GATE.z) < 14 && last.x < GATE.x);
});

test("the road's signs: lit for whoever stood there with him beaten, out as they are passed, lit again next time until the gate is reached", async () => {
  const { LIFT } = await import("../../systems/shift-lift.ts");
  const kept = new Map<string, string>(), was = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } });
  try {
    LIFT.bind("solo.Ada");
    const open = new Set(["gate"]);
    const visit = (at: { x: number; z: number }) => {
      const w = makeWorld(at);
      Object.assign(w.env, { flag: (f: string) => open.has(f) });
      Object.assign(w.env.col, { hit: () => false });
      w.bram.setDead();
      step(w, 1);
      return w;
    };
    const light = (w: ReturnType<typeof makeWorld>) => w.parent.children.find((o) => o.name === "bram-road-light") as THREE.Mesh;
    const dims = (w: ReturnType<typeof makeWorld>) => { const a = light(w).geometry.getAttribute("aDim"), n = a.count / roadStops.length; return roadStops.map((_, i) => +a.getX(i * n).toFixed(2)); };
    const go = (w: ReturnType<typeof makeWorld>, i: number) => { w.foe.x = roadStops[i].x + 1; w.foe.z = roadStops[i].z; step(w, 15); };

    assert.ok(!light(visit(roadStops[6])).visible, "not for one who never stood in his glade");
    open.clear();
    assert.ok(!light(visit({ x: 40, z: 111 })).visible, "nor while the gate cannot be opened");
    open.add("cookie");
    const w = visit({ x: 24, z: 112 });
    assert.ok(light(w).visible && dims(w).every((d) => d === 0));
    go(w, 0); go(w, 1);
    assert.deepEqual(dims(w).slice(0, 3), [1, 1, 0], "behind you out, ahead still lit");
    w.foe.x = roadStops[2].x + ROAD.passed + 3; w.foe.z = roadStops[2].z; step(w, 5);
    assert.equal(dims(w)[2], 0, "not until it is passed");

    const again = visit(roadStops[6]);
    step(again, 15);
    assert.ok(light(again).visible, "after a reload, wherever you are on the road");
    assert.equal(dims(again)[7], 0);
    go(again, roadStops.length - 1);
    assert.ok(dims(again).every((d) => d === 1));
    assert.equal(said(again).filter((t) => /Green Gate/.test(t)).length, 1);
    assert.ok(!light(visit(roadStops[6])).visible, "the gate reached, they have done their work");

    LIFT.bind("solo.Bea");
    assert.ok(!light(visit(roadStops[6])).visible, "another character's are their own");
    assert.ok(light(visit({ x: 24, z: 112 })).visible);
    assert.deepEqual([...kept.keys()].sort(), ["veyrmarch.bramRoad.solo.Ada", "veyrmarch.bramRoad.solo.Bea"]);
    w.bram.dispose();
    assert.equal(light(w), undefined);
  } finally {
    LIFT.bind("");
    if (was) Object.defineProperty(globalThis, "localStorage", was); else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});
