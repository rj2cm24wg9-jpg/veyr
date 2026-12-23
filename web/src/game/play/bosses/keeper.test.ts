import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { seedRng } from "../../engine/rng.ts";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { ITEMS } from "../../data/items.ts";
import { SPEEDS } from "../../content.ts";
import type { BossEnv } from "../bossapi";
import type { PlayerState } from "../env";
import { SCALE_Z } from "./keeper-scale.ts";
import { KEEPER, Keeper, SHAPE, SQUARES, TELL, keeperPhase, weightEvery } from "./keeper.ts";

type Hurt = { q: PlayerState; dmg: number; o: { unblockable?: boolean; parryable?: boolean; source?: { stagger: (t: number) => void } } };

/** The Keeper in a flat yard. Players are placed from the yard's centre. */
function world(...at: [number, number][]) {
  seedRng(7);
  const cx = 3000 + KEEPER.x, cz = KEEPER.z;
  const foes = at.map(([x, z]) => ({ x: cx + x, z: cz + z, zone: "kingdom", dead: false }) as unknown as PlayerState);
  const hurts: Hurt[] = [], hazards: { r: number; t: number }[] = [], said: string[] = [], floats: string[] = [];
  const out = { decals: 0 };
  const quiet = new Proxy({}, { get: () => () => undefined });
  const env = {
    time: 0, player: foes[0], players: () => foes, heard: () => true, audio: quiet, dust: quiet, sparks: quiet, flashes: quiet, shake: () => {},
    decals: { get: () => (out.decals++, { show: () => {} }), release: (d: unknown) => { if (d) out.decals--; } },
    hurt: (q: PlayerState, dmg: number, _x: number, _z: number, o: Hurt["o"]) => (hurts.push({ q, dmg, o }), true),
    hazard: (_q: PlayerState, h: { r: number; t: number }) => hazards.push(h),
    speak: (s: string) => said.push(s), floater: (s: string) => floats.push(s),
    col: { resolve: (x: number, z: number) => ({ x, z }) }, groundAt: () => 0, blocked: () => false,
  };
  const parent = new THREE.Group();
  const boss = new Keeper(env as unknown as BossEnv, parent);
  const step = (dt = 0.05) => { env.time += dt; boss.update(dt, true); };
  /** Runs until `st`, and returns the seconds it took. */
  const until = (st: string, max = 60, each?: () => void) => {
    let t = 0;
    for (; t < max && boss.st !== st; t += 0.05) { step(); each?.(); }
    assert.equal(boss.st, st, `reached ${st}`);
    return t;
  };
  const put = (i: number, x: number, z: number) => { foes[i].x = cx + x; foes[i].z = cz + z; };
  /** Keeps player `i` a step in front of him. */
  const shadow = (i = 0, d = 2) => { foes[i].x = boss.x; foes[i].z = boss.z - d; };
  return { boss, env, foes, hurts, hazards, said, floats, out, parent, step, until, put, shadow, cx, cz };
}
/** Into a phase, past the turn. */
function inPhase(w: ReturnType<typeof world>, n: 2 | 3) {
  w.boss.startIntro();
  w.until("stalk");
  w.boss.netHit(KEEPER.hp * (n === 2 ? 0.6 : 0.3), w.cx, 0, false, false);
  w.until("turn");
  w.until("stalk");
  w.hurts.length = 0;
}

test("he stands between Bram and Boe for every party, and is not registered until his migration is approved", () => {
  for (const n of [1, 2, 3, 4]) {
    assert.ok(bossHp(BOSSES.bram, n) < bossHp(KEEPER, n) && bossHp(KEEPER, n) < bossHp(BOSSES.boe, n));
  }
  assert.ok(BOSSES.bram.xp < KEEPER.xp && KEEPER.xp < BOSSES.boe.xp);
  assert.ok(BOSSES.bram.crowns < KEEPER.crowns && KEEPER.crowns < BOSSES.boe.crowns);
  assert.equal(BOSSES[KEEPER.id], undefined);
  assert.ok(KEEPER.rewards.length && KEEPER.rewards.every(([id]) => ITEMS[id]), "the game reads every boss's first reward");
});

test("the sword is parryable and blockable, after a full warning, and a parry leaves him reeling", () => {
  const w = world([0, 0]);
  w.boss.startIntro();
  w.until("tell", 20, () => w.shadow());
  assert.equal(w.hurts.length, 0);
  assert.ok(w.until("swing", 5) >= TELL.blow - 0.06);
  w.step();
  assert.equal(w.hurts.length, 1);
  const { o } = w.hurts[0];
  assert.ok(o.parryable && !o.unblockable);
  o.source!.stagger(1.3);
  assert.equal(w.boss.st, "stagger");
  assert.ok(w.boss.hitFlags(w.boss.x, w.boss.z - 1).dizzy);
});

test("from range the sword lunges down a lane: guardable, and a step aside clears it", () => {
  for (const aside of [false, true]) {
    const w = world([0, -5]);
    w.boss.startIntro();
    w.until("thrusttell", 20);
    for (let i = 0; i < 12; i++) w.step(); // his aim is set at 60% of the warning
    if (aside) w.put(0, 2.6, -5);
    w.until("thrust", 5);
    w.until("recover", 5);
    assert.equal(w.hurts.length, aside ? 0 : 1);
    if (!aside) assert.ok(!w.hurts[0].o.unblockable);
  }
});

test("the beam crushes the half it falls on and no other, then he takes up that pan's weapon", () => {
  const w = world([6, 0], [-6, 0]);
  w.boss.startIntro();
  assert.equal(w.boss.side, -1);
  assert.ok(w.until("weigh", 60) < 40);
  w.put(0, 6, 0);
  w.put(1, -6, 0);
  w.hurts.length = 0;
  assert.ok(w.until("fall", 5) >= TELL.weigh - 0.06);
  assert.equal(w.boss.side, 1);
  assert.deepEqual(w.hurts.map((h) => h.q), [w.foes[0]]);
  assert.ok(w.hurts[0].o.unblockable);
});

test("the mace cannot be blocked; its circle stays where the warning began, so leaving it is enough", () => {
  for (const leave of [false, true]) {
    const w = world([0, 0]);
    w.boss.startIntro();
    w.until("fall", 60, () => { w.shadow(); w.foes[0].x = w.cx - 3; });
    w.until("maultell", 20, () => w.shadow());
    w.hurts.length = 0;
    if (leave) w.foes[0].x += SHAPE.maul.r + 0.1;
    assert.ok(w.until("maul", 5) >= TELL.maul - 0.06);
    assert.equal(w.hurts.length, leave ? 0 : 1);
    if (!leave) assert.ok(w.hurts[0].o.unblockable && !w.hurts[0].o.parryable);
  }
});

test("phase two: loaded pans throw weights, only his own blow breaks one, and they go in turn", () => {
  const w = world([0, 0]);
  inPhase(w, 2);
  assert.deepEqual(w.boss.loaded, { [-1]: true, 1: true });
  // far from the pans his blows break nothing, and the weights keep coming
  for (let i = 0; i < 400; i++) { w.put(0, w.boss.side * 3, -7); w.step(); }
  assert.deepEqual(w.boss.loaded, { [-1]: true, 1: true });
  assert.ok(w.hazards.length >= 2, `weights: ${w.hazards.length}`);
  assert.ok(w.hazards.every((h) => h.t >= 1.2));
  // stand by whichever pan is down
  const order: number[] = [];
  for (let i = 0; i < 2400 && order.length < 2; i++) {
    const p = w.boss.panAt(w.boss.side);
    w.foes[0].x = p.x;
    w.foes[0].z = p.z - 1;
    const before = { ...w.boss.broken };
    w.step();
    for (const s of [-1, 1] as const) if (w.boss.broken[s] && !before[s]) { order.push(s); assert.equal(w.boss.st, "stagger"); }
  }
  assert.equal(order.length, 2);
  assert.notEqual(order[0], order[1]);
  const n = w.hazards.length;
  for (let i = 0; i < 400; i++) w.step();
  assert.equal(w.hazards.length, n, "empty pans throw nothing");
});

test("the final charge takes everyone, unless one of them stands on the passenger square", () => {
  for (const saved of [false, true]) {
    const w = world([0, 0], [3, 2]);
    inPhase(w, 3);
    w.until("levy", 20);
    w.hurts.length = 0;
    w.put(0, 0, 0);
    w.put(1, 3, 2);
    const s = w.boss.squareAt();
    if (saved) { w.foes[1].x = s.x; w.foes[1].z = s.z; }
    let t = 0;
    for (; w.boss.st === "levy"; t += 0.05) w.step();
    assert.ok(t >= TELL.levy - 0.06);
    assert.equal(w.boss.st, saved ? "stagger" : "levied");
    assert.equal(w.hurts.length, saved ? 0 : 2);
  }
});

test("every warning leaves time to answer it on foot", () => {
  // the beam: from the far edge of a half to the middle, at a run
  assert.ok(KEEPER.r / SPEEDS.sprint < TELL.weigh);
  assert.ok(SHAPE.weight.r / SPEEDS.walk < SHAPE.weight.t);
  // the charge: from anywhere in the yard to the square he opens (the nearest over 4 m off), with half a second to read it
  let worst = 0;
  for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) {
    if (Math.hypot(x, z) > KEEPER.r) continue;
    worst = Math.max(worst, Math.min(...SQUARES.map(([a, b]) => Math.hypot(a - x, b - z)).filter((d) => d > 4)));
  }
  assert.ok(worst / SPEEDS.sprint + 0.5 < TELL.levy, `${worst} m`);
  for (const [, z] of SQUARES) assert.ok(z < SCALE_Z - 4, "clear of the scale");
});

test("phases follow his health, and a big blow skips straight to the last", () => {
  assert.deepEqual([100, 67, 66, 34, 33, 1].map((h) => keeperPhase(h, 100)), [1, 1, 2, 2, 3, 3]);
  assert.ok(weightEvery(2) < weightEvery(1) && weightEvery(0) === Infinity);
  const w = world([0, 0]);
  inPhase(w, 3);
  assert.equal(w.boss.phaseN, 3);
  assert.deepEqual(w.boss.loaded, { [-1]: false, 1: false });
});

test("a puppet shows the runner's fight and hurts nobody", () => {
  const run = world([6, 0]), pup = world([6, 0]);
  pup.boss.setPuppet(true);
  inPhase(run, 2);
  for (let i = 0; i < 1200; i++) {
    run.step();
    pup.boss.applySnap(JSON.parse(JSON.stringify(run.boss.snap())));
    pup.step();
    assert.equal(pup.boss.st, run.boss.st);
    assert.equal(pup.boss.side, run.boss.side);
    assert.deepEqual(pup.boss.broken, run.boss.broken);
  }
  assert.ok(Math.hypot(pup.boss.x - run.boss.x, pup.boss.z - run.boss.z) < 1.5);
  assert.equal(pup.hurts.length + pup.hazards.length, 0);
});

test("he falls once, and a reset or a dispose leaves nothing behind", () => {
  const w = world([0, 0]);
  w.boss.startIntro();
  w.until("tell", 20, () => w.shadow());
  assert.equal(w.out.decals, 1);
  w.boss.netHit(0, w.cx, 0, true, false);
  assert.equal(w.boss.st, "dying");
  assert.equal(w.out.decals, 0);
  w.until("dead", 6);
  w.boss.reset();
  assert.equal(w.boss.st, "dormant");
  assert.equal(w.boss.hp, KEEPER.hp);
  w.boss.dispose();
  assert.equal(w.parent.children.length, 0);
});
