import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import * as THREE from "three";
import { BOSSES, bossHp } from "../../data/bosses.ts";
import { PRESS_MIN_TELL } from "../../data/bosstune.ts";
import { SEAMS } from "../../data/mining.ts";
import { ITEMS, PLAY_ITEMS } from "../../data/items.ts";
import { ZONES } from "../../data/zones.ts";
import { mineFloor, mineHeadroom, mineInside } from "../../world/mineLayout.ts";
import type { BossEnv } from "../bossapi";
import type { HurtOpts, PlayerState } from "../env";
import { QUESTS } from "../../data/quests.ts";
import { BEASTS } from "../../data/codex.ts";
import type { ShiftParts } from "./shift-below";
import type { StoryParts } from "./shift-story";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
});
const { ShiftBelow, SHIFT, SHIFT_BELOW, CRANKS, oreHides, rackHides } = await import("./shift-below.ts");
const { TAGS, PIN, RACK, PULL, FOOD, SEAM, EMPTY, STORY_PARTS } = await import("./shift-story.ts");
const { KIT, kitOf, pieces } = await import("./shift-kit.ts");
const { seamNodes } = await import("../../world/mining.ts");
const { SHIFT_QUEST } = await import("./shift-below.register.ts").finally(() => hooks.deregister());

const OX = ZONES.mine.ox;
const DT = 1 / 30;
type Hurt = { q: PlayerState; dmg: number; x: number; z: number; o: HurtOpts };
type Show = { shape: number; x: number; z: number; yaw: number; r: number; p: number; color?: number };

/** `sealed`: as a player first finds it, with the errand still to do. Otherwise the lift has been called. */
function world(at: [number, number][] = [[-2.5, 63.9]], sealed = false) {
  const flags: Record<string, boolean> = { bram: true };
  const hurts: Hurt[] = [];
  const words: string[] = [];
  const shows: Show[] = [];
  let out = 0; // decals not given back
  const foes = at.map(([x, z]) => ({ x: OX + x, z, y: 0, zone: "mine", dead: false, iframe: 0 }) as unknown as PlayerState);
  const quiet = new Proxy({}, { get: () => () => undefined });
  const env = {
    flag: (f: string) => !!flags[f],
    time: 0, player: foes[0], players: () => foes, heard: () => true, audio: quiet, dust: quiet, sparks: quiet, flashes: quiet, shake: () => {},
    speak: (t: string) => words.push(t), floater: (t: string) => words.push(t),
    decals: {
      get: () => (out++, { show: (shape: number, x: number, _y: number, z: number, yaw: number, r: number, p: number, o: { color?: number }) => shows.push({ shape, x, z, yaw, r, p, color: o.color }) }),
      release: (d: unknown) => void (d && out--),
    },
    hurt: (q: PlayerState, dmg: number, x: number, z: number, o: HurtOpts) => (hurts.push({ q, dmg, x, z, o }), true),
    col: { resolve: (x: number, z: number, _r?: number) => ({ x, z }) },
    groundAt: (x: number, z: number) => mineFloor(x - OX, z),
    blocked: (x: number, z: number) => !mineInside(x - OX, z),
  };
  const parent = new THREE.Group();
  const piece = () => ({ geo: new THREE.BufferGeometry(), at: new THREE.Vector3() });
  const parts = Object.fromEntries(["frame", "lamps", "drum", "hook", "chain", "cage_b", "crank_post", "crank_wheel"].map((n) => [n, piece()])) as ShiftParts;
  const boss = new ShiftBelow(env as unknown as BossEnv, parent, parts, Object.fromEntries(STORY_PARTS.map((n) => [n, new THREE.BufferGeometry()])) as StoryParts);
  if (!sealed) {
    boss.story.pulls = 2;
    boss.reset();
  }
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      env.time += DT;
      boss.update(DT, true);
    }
  };
  /** runs until `f`; returns seconds taken */
  const until = (f: () => boolean, max = 40) => {
    let t = 0;
    while (!f()) {
      assert.ok(t < max, `gave up in ${boss.st}, phase ${boss.phaseN}`);
      tick();
      t += DT;
    }
    return t;
  };
  const hit = (hp: number) => boss.netHit(hp, foes[0].x, foes[0].z, false, false);
  const toPhase = (n: 2 | 3) => {
    if (boss.st === "dormant") boss.startIntro();
    until(() => boss.st === "haul");
    hit(Math.floor(boss.max * (n === 2 ? 0.6 : 0.3)));
    until(() => boss.phaseN === n && boss.st === "haul");
  };
  return { boss, env, flags, foes, hurts, words, shows, parent, tick, until, hit, toPhase, held: () => out };
}

test("data: sits between Bram and Boe, pays items that exist, and is not registered by this change", () => {
  assert.equal(BOSSES.shift_below, undefined);
  assert.ok(BOSSES.bram.hp < SHIFT_BELOW.hp && SHIFT_BELOW.hp < BOSSES.boe.hp);
  assert.deepEqual([1, 2, 3, 4].map((n) => bossHp(SHIFT_BELOW, n)), [660, 1056, 1452, 1848]);
  for (const [id] of SHIFT_BELOW.rewards) assert.ok(ITEMS[id], id);
  assert.ok(!Object.values(BOSSES).some((b) => b.zone === SHIFT_BELOW.zone), "one boss to a zone");
});

test("the landing: both cranks and the whole floor can be reached, and a raised cage fits under the roof", () => {
  for (const c of CRANKS) {
    for (let a = 0; a < 6.28; a += 0.5) {
      const r = 0.7; // somewhere to stand on every side of the post
      assert.ok(mineInside(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r), `crank ${c.x} at ${a}`);
    }
    for (const s of SEAMS) if (s.zone === "mine") assert.ok(Math.hypot(s.x - c.x, s.z - c.z) > 1.35 + SHIFT.crank.r, `ore ${s.id} leaves the crank's ring clear`);
    assert.ok(Math.hypot(c.x - SHIFT_BELOW.x, c.z - SHIFT_BELOW.z) < SHIFT_BELOW.r, "inside the arena");
  }
  assert.ok(CRANKS[0].x < SHIFT_BELOW.x && CRANKS[1].x > SHIFT_BELOW.x, "one each side");
  assert.ok(mineHeadroom(SHIFT_BELOW.x, SHIFT_BELOW.z) > 4 + 3.3, "4 m of lift and a 3.3 m cage");
});

test("tells are long enough to answer: hook and chain 0.65 s, falling cages 1.2 s and half a second standing still", () => {
  assert.ok(Math.min(SHIFT.sway.tell, SHIFT.sway.back, SHIFT.lash.tell) >= 0.65);
  assert.ok(SHIFT.drop.hoist + SHIFT.drop.fall >= PRESS_MIN_TELL && SHIFT.second.tell >= PRESS_MIN_TELL);
  assert.ok(SHIFT.drop.lock + SHIFT.drop.fall >= 0.5 && SHIFT.second.lock >= 0.5);
});

test("phase one goes hook, chain, hook, drop, each after its own red tell", () => {
  const w = world();
  w.boss.startIntro();
  const seen: string[] = [];
  let last = "";
  for (let i = 0; i < 900 && seen.length < 4; i++) {
    w.tick();
    if (w.boss.st !== last && ["swaytell", "lashtell", "hoist"].includes(w.boss.st)) seen.push(w.boss.st);
    last = w.boss.st;
  }
  assert.deepEqual(seen, ["swaytell", "lashtell", "swaytell", "hoist"]);
  assert.deepEqual([...new Set(w.shows.map((s) => s.shape))].sort(), [0, 1, 2], "ring, cone and line");
  assert.ok(w.shows.every((s) => s.color === 0xd8452a), "every one red; no crank ring yet");
});

test("the hook hits only in front, can be blocked and parried, and a parry opens the axle", () => {
  const w = world();
  w.boss.startIntro();
  w.until(() => w.boss.st === "sway");
  w.tick();
  assert.equal(w.hurts.length, 1);
  assert.ok(w.hurts[0].o.parryable && !w.hurts[0].o.unblockable);
  assert.equal(w.hurts[0].o.src, "shift_below");
  w.tick(5);
  assert.equal(w.hurts.length, 1, "once a swing");
  w.hurts[0].o.source!.stagger(1.5);
  assert.equal(w.boss.st, "stagger");
  assert.ok(w.boss.hitFlags().dizzy);

  const b = world();
  b.boss.startIntro();
  b.until(() => b.boss.st === "swaytell" && b.boss.t < 0.2);
  b.foes[0].x = b.boss.x - Math.sin(b.boss.yaw) * 2; // through to its back once it has stopped turning
  b.foes[0].z = b.boss.z - Math.cos(b.boss.yaw) * 2;
  b.until(() => b.boss.st === "rest");
  assert.equal(b.hurts.length, 0);
});

test("the chain can be blocked but not parried, and misses whoever steps off its line", () => {
  for (const step of [false, true]) {
    const w = world([[-2.5, 67.4]]);
    w.boss.startIntro();
    w.until(() => w.boss.st === "lashtell" && w.boss.t < 0.3);
    if (step) {
      w.foes[0].x += Math.cos(w.boss.yaw) * 1.6;
      w.foes[0].z -= Math.sin(w.boss.yaw) * 1.6;
    }
    w.until(() => w.boss.st === "rest");
    const lash = w.hurts.filter((h) => h.dmg === SHIFT.lash.dmg);
    assert.equal(lash.length, step ? 0 : 1);
    if (!step) assert.ok(!lash[0].o.parryable && !lash[0].o.unblockable);
    w.boss.parry(1);
    assert.equal(w.boss.st, "rest");
  }
});

test("the drop follows, then holds still; walking out of it is enough, and the jam opens the axle", () => {
  for (const walk of [false, true]) {
    const w = world();
    w.boss.startIntro();
    w.until(() => w.boss.st === "hoist");
    w.tick(3);
    assert.equal(w.boss.canTakeHit(), false, "out of reach");
    w.until(() => w.boss.t <= SHIFT.drop.lock);
    const ring = w.shows.at(-1)!;
    w.hurts.length = 0;
    let secs = 0;
    while ((w.boss.st as string) !== "jam") {
      if (walk) w.foes[0].z += 4 * DT; // an ordinary walk
      w.tick();
      secs += DT;
      if ((w.boss.st as string) !== "jam") assert.deepEqual([w.shows.at(-1)!.x, w.shows.at(-1)!.z], [ring.x, ring.z]);
    }
    assert.ok(Math.abs(secs - 0.7) < 0.1, `${secs}`);
    assert.equal(w.hurts.length, walk ? 0 : 1);
    if (!walk) assert.ok(w.hurts[0].o.unblockable);
    assert.ok(w.boss.canTakeHit() && w.boss.hitFlags().dizzy);
    assert.ok(w.until(() => !w.boss.hitFlags().dizzy) > 2.4);
  }
});

test("the drop goes to whoever hangs back, and never into rock", () => {
  const w = world([[-2.5, 62.9], [-9, 62.5]]);
  w.boss.startIntro();
  w.until(() => w.boss.st === "fall");
  assert.ok(w.boss.x < OX - 6.5, "the far player");
  assert.ok(mineInside(w.boss.x - OX, w.boss.z));
});

test("neither cage comes down on an ore boulder", () => {
  const w = world([[-4.6, 65.4]]); // up against the black iron at (-5.1, 66)
  const ore = SEAMS.find((s) => s.id === "seam_mine_blackiron_1")!;
  w.env.col.resolve = (x: number, z: number, r = 0) => {
    const d = Math.hypot(x - OX - ore.x, z - ore.z), need = 1.35 + r;
    return d >= need ? { x, z } : { x: OX + ore.x + ((x - OX - ore.x) / d) * need, z: ore.z + ((z - ore.z) / d) * need };
  };
  w.boss.startIntro();
  w.until(() => w.boss.st === "jam");
  assert.ok(Math.hypot(w.boss.x - OX - ore.x, w.boss.z - ore.z) >= 1.35 + 0.8 - 0.06);
});

test("phase two waits for the blow under way, then sends a second cage after the first", () => {
  const w = world();
  w.boss.startIntro();
  w.until(() => w.boss.st === "swaytell");
  w.hit(360);
  assert.ok(w.until(() => w.boss.st === "surge") > 0.8, "the tell and the swing played out");
  assert.equal(w.boss.canTakeHit(), false);
  w.until(() => w.boss.second !== null);
  const born = w.env.time;
  w.until(() => w.boss.st === "jam");
  const first = w.env.time;
  assert.ok(w.boss.second, "still coming when the first has landed");
  w.hurts.length = 0;
  w.until(() => w.boss.second === null);
  assert.ok(w.env.time - born >= PRESS_MIN_TELL && w.env.time - first > 0.4);
  assert.equal(w.hurts[0].dmg, SHIFT.second.dmg);
  assert.equal(w.boss.st, "jam", "the axle is still open after it");
  assert.ok(w.boss.t > 1.5);
});

test("either crank pins the second cage, even one already falling, and is then spent for a while", () => {
  for (const i of [0, 1]) {
    const w = world();
    w.boss.startIntro();
    w.until(() => w.boss.st === "haul");
    assert.equal(w.boss.crankReady(i), false, "nothing to stop in phase one");
    w.toPhase(2);
    w.until(() => w.boss.st === "hoist");
    [w.foes[0].x, w.foes[0].z] = [w.boss.cranks[i].x, w.boss.cranks[i].z + 0.8];
    w.until(() => w.boss.pinned > 0, 3);
    assert.equal(w.boss.second, null);
    assert.ok(w.words.includes("Second cage pinned!"));
    assert.equal(w.boss.crankReady(0) || w.boss.crankReady(1), false);
    w.until(() => w.boss.st === "jam");
    w.until(() => w.boss.st === "hoist");
    w.until(() => w.boss.st === "jam");
    assert.equal(w.boss.second, null, "the next drop comes alone");
    w.foes[0].x = w.boss.cx;
    w.until(() => w.boss.crankReady(i), 20);
  }
});

test("leaving a crank early loses the turn", () => {
  const w = world();
  w.toPhase(2);
  const c = w.boss.cranks[1];
  [w.foes[0].x, w.foes[0].z] = [c.x, c.z + 0.8];
  w.tick(15);
  assert.ok(c.turned > 0.4 && c.turned < 1);
  w.foes[0].x = w.boss.cx;
  w.tick(40);
  assert.equal(c.turned, 0);
  assert.equal(w.boss.pinned, 0);
});

test("phase three repeats one beat; it slips by itself, but a crank opens it sooner and for longer", () => {
  const w = world();
  w.toPhase(2);
  w.toPhase(3);
  const beats: string[] = [];
  let last = "";
  w.until(() => {
    if (w.boss.st !== last && ["swaytell", "hoist"].includes(w.boss.st)) beats.push(w.boss.st);
    last = w.boss.st;
    return w.words.includes("The drum slips!");
  }, 60);
  assert.deepEqual(beats, Array(3).fill(["swaytell", "swaytell", "hoist"]).flat());
  const slip = w.until(() => !w.boss.hitFlags().dizzy);

  w.until(() => w.boss.st === "hoist");
  [w.foes[0].x, w.foes[0].z] = [w.boss.cranks[0].x, w.boss.cranks[0].z + 0.8];
  w.until(() => w.words.includes("Drum brake on!"), 3);
  w.until(() => w.boss.st === "stopped", 1);
  assert.ok(w.until(() => !w.boss.hitFlags().dizzy) > slip + 1.5);
});

test("a blow through both thresholds still shows phase two before three", () => {
  const w = world();
  w.boss.startIntro();
  w.until(() => w.boss.st === "haul");
  w.hit(50);
  w.until(() => w.boss.st === "surge");
  assert.equal(w.boss.phaseN, 2);
  w.until(() => w.boss.phaseN === 3, 5);
});

test("a puppet shows the same fight and never strikes; it can take over without an unseen blow", () => {
  const a = world();
  const b = world();
  b.boss.setPuppet(true);
  a.toPhase(2);
  const send = () => b.boss.applySnap(JSON.parse(JSON.stringify(a.boss.snap())));
  for (let i = 0; i < 400 && !(a.boss.second && a.boss.st === "fall"); i++) {
    a.tick();
    b.tick();
    if (i % 3 === 0) send();
  }
  send();
  assert.equal(b.boss.st, "fall");
  assert.equal(b.boss.phaseN, 2);
  assert.ok(b.boss.second);
  assert.equal(b.hurts.length, 0);
  assert.equal(b.boss.hp, a.boss.hp);
  b.boss.setPuppet(false);
  assert.equal(b.boss.st, "rest");
  assert.equal(b.boss.second, null);
  b.until(() => b.hurts.length > 0);
  assert.ok(["sway", "lash", "jam"].includes(b.boss.st), "its next blow had a tell of its own");
  b.boss.applySnap({ s: 3 });
  b.boss.applySnap(null);
  assert.ok(Number.isFinite(b.boss.x));
});

test("it dies once, lets go of every ring, and a reset starts it clean", () => {
  const w = world();
  w.toPhase(2);
  w.until(() => w.boss.second !== null);
  w.hit(0);
  assert.equal(w.boss.st, "dying");
  assert.equal(w.held(), 0);
  w.hurts.length = 0;
  w.until(() => w.boss.st === "dead", 5);
  assert.equal(w.hurts.length, 0, "nothing lands after it");
  assert.equal(w.words.filter((t) => t.startsWith("That one was for the dog")).length, 1);
  w.boss.reset();
  assert.deepEqual([w.boss.st, w.boss.phaseN, w.boss.hp, w.boss.second, w.boss.pinned], ["dormant", 1, 660, null, 0]);
  w.boss.startIntro();
  w.until(() => w.boss.st === "hoist");
  w.boss.dispose();
  assert.equal(w.held(), 0);
  assert.equal(w.parent.children.length, 0);
});

test("an empty landing: it goes home and waits", () => {
  const w = world();
  w.boss.startIntro();
  w.until(() => w.boss.st === "haul");
  w.foes[0].dead = true;
  w.tick(200);
  assert.equal(w.boss.st, "haul");
  assert.ok(Math.hypot(w.boss.x - w.boss.cx, w.boss.z - w.boss.cz) < 0.3);
});

const go = (w: ReturnType<typeof world>, at: { x: number; z: number }, seconds: number, i = 0) => {
  w.foes[i].x = OX + at.x;
  w.foes[i].z = at.z;
  w.tick(Math.ceil(seconds / DT));
};

test("the errand: sealed until Bram falls, even for someone who walks straight in", () => {
  const w = world([[0, 4]], true);
  w.flags.bram = false;
  for (const t of TAGS) go(w, t, 0.2);
  go(w, PIN, 0.2);
  go(w, RACK, 3);
  go(w, PULL, 5);
  assert.deepEqual([w.boss.st, w.boss.story.tags, w.boss.story.pin, w.boss.story.pulls], ["sealed", 0, false, 0]);
  assert.ok(w.words.some((t) => t.includes("Bram")), "it says why");
  assert.equal(w.boss.active, false);
  assert.equal(w.boss.canTakeHit(), false);
});

test("the errand: three tags and a pin, the rack, an empty lift, then the second pull wakes it", () => {
  const w = world([[0, 20]], true);
  go(w, RACK, 2);
  assert.ok(w.words.some((t) => t.includes("the pithead") && t.includes("the Cart Hall")), "the board says where to look");
  go(w, PULL, 3);
  assert.equal(w.boss.story.pulls, 0, "nothing runs without the tags");
  for (const t of [TAGS[2], TAGS[0]]) go(w, t, 0.1);
  go(w, PIN, 0.1);
  go(w, RACK, 2);
  assert.equal(w.boss.story.hung, false);
  go(w, TAGS[1], 0.1);
  go(w, RACK, 1.2);
  assert.equal(w.boss.story.hung, true);
  go(w, PULL, 1.2);
  assert.equal(w.boss.story.pulls, 1);
  assert.equal(w.boss.st, "sealed", "the first time it is empty");
  w.tick(Math.ceil(EMPTY / DT));
  w.until(() => w.boss.st === "dormant", 2);
  // a lost fight: no second summoning
  w.boss.startIntro();
  w.until(() => w.boss.st === "haul");
  w.boss.reset();
  assert.equal(w.boss.st, "dormant");
  // another world, where Bram still stands
  w.flags.bram = false;
  w.boss.reset();
  assert.deepEqual([w.boss.st, w.boss.story.tags, w.boss.story.pulls], ["sealed", 0, 0]);
  w.boss.dispose();
  assert.equal(w.held(), 0);
});

test("the errand is shared: a watcher sees each step, and can finish it", () => {
  const a = world([[0, 20], [0, 20]], true);
  const b = world([[0, 20]], true);
  b.boss.setPuppet(true);
  go(a, TAGS[0], 0.1);
  go(a, TAGS[1], 0.1, 1);
  b.boss.applySnap(JSON.parse(JSON.stringify(a.boss.snap())));
  assert.equal(b.boss.story.tags, 3);
  assert.equal(b.words.filter((t) => t.startsWith("Punched tag")).length, 2);
  b.tick(5);
  assert.equal(b.boss.st, "sealed");
  b.boss.setPuppet(false);
  go(b, TAGS[2], 0.1);
  assert.equal(b.boss.story.tags, 7);
});

test("every stop of the errand is on open floor, out of the ore and off the landing's cranks", () => {
  for (const p of [...TAGS, PIN, RACK, PULL, FOOD, SEAM]) {
    assert.ok(mineInside(p.x, p.z), JSON.stringify(p));
    for (const s of SEAMS.filter((q) => q.zone === "mine")) assert.ok(Math.hypot(s.x - p.x, s.z - p.z) > 2, `${JSON.stringify(p)} in ${s.id}`);
    for (const c of CRANKS) assert.ok(Math.hypot(c.x - p.x, c.z - p.z) > 2);
  }
  assert.ok(Math.hypot(PULL.x - SHIFT_BELOW.x, PULL.z - SHIFT_BELOW.z) < SHIFT_BELOW.r - 1.5, "whoever pulls it is on the landing when it comes");
});

test("Bram's Maul: a heavy swing staggers the cage out of its blow, then needs a while; nothing else does", () => {
  const w = world();
  w.boss.startIntro();
  w.until(() => w.boss.st === "swaytell");
  const swing = (main: string, heavy = true) => {
    w.foes[0].main = main;
    w.boss.netHit(w.boss.hp - 5, w.foes[0].x, w.foes[0].z, heavy, false);
  };
  swing("wpn_iron_mace");
  swing(KIT.maul.id, false);
  assert.equal(w.boss.st, "swaytell");
  swing(KIT.maul.id);
  assert.equal(w.boss.st, "stagger");
  assert.ok(w.boss.hitFlags().dizzy, "the axle is open");
  assert.equal(w.hurts.length, 0);
  w.until(() => w.boss.st === "swaytell" || w.boss.st === "lashtell");
  const st = w.boss.st;
  swing(KIT.maul.id);
  assert.equal(w.boss.st, st, "not twice running");
});

test("steel takes the chain on the plate; it is no help against the hook or a falling cage", () => {
  const lash = (kit?: string) => {
    const w = world();
    w.foes[0].kit = kit;
    w.boss.startIntro();
    w.until(() => w.boss.st === "lash");
    w.foes[0].x = w.boss.x + Math.sin(w.boss.yaw) * 2;
    w.foes[0].z = w.boss.z + Math.cos(w.boss.yaw) * 2;
    w.hurts.length = 0;
    w.until(() => w.boss.st === "rest");
    return w;
  };
  assert.deepEqual(lash().hurts.map((h) => h.dmg), [18]);
  assert.deepEqual(lash("s2").hurts.map((h) => h.dmg), [11]);
  const w = lash("s5");
  assert.equal(w.hurts.length, 0);
  assert.ok(w.words.includes("Steel holds!"));
  w.until(() => w.boss.st === "fall");
  w.foes[0].x = w.boss.x;
  w.foes[0].z = w.boss.z;
  w.until(() => w.hurts.some((h) => h.o.unblockable));
  assert.equal(w.hurts.at(-1)!.dmg, 28);
});

test("silver is quick after a dodge, only in the fight and only for a moment", () => {
  const w = world();
  w.foes[0].kit = "v5";
  w.foes[0].action = "dodge";
  w.tick(2);
  assert.equal(w.boss.footing(), 1, "asleep");
  w.boss.startIntro();
  w.tick(2);
  assert.equal(w.boss.footing(), KIT.silver.five.pace);
  w.foes[0].action = "none";
  w.tick(Math.ceil(KIT.silver.five.t / DT) + 1);
  assert.equal(w.boss.footing(), 1);
});

test("the kit is read from the real items: body pieces only, two at least, and mixing works", () => {
  const worn = (...ids: string[]) => ids.map((id) => (assert.ok(PLAY_ITEMS[id], id), PLAY_ITEMS[id]));
  const five = (p: string) => ["head", "chest", "hands", "legs", "feet"].map((s) => p + s);
  assert.equal(kitOf(worn(...five("arm_steel_"))), "s5");
  assert.equal(kitOf(worn(...five("arm_home_silver_"), "arm_steel_kite")), "v5");
  assert.equal(kitOf(worn("arm_steel_head", "arm_steel_feet", "arm_home_silver_chest", "arm_home_silver_legs", "arm_home_silver_hands")), "s2v3");
  assert.equal(kitOf(worn("arm_steel_head", "arm_steel_kite")), undefined);
  assert.deepEqual([pieces({ kit: "s2v3" }, "s"), pieces({ kit: "s2v3" }, "v"), pieces({}, "s")], [2, 2, 0]);
  assert.ok(ITEMS[KIT.maul.id]);
});

test("release data: ready but not in the game, and it asks for nothing that is not there", () => {
  assert.equal(BEASTS.boss_shift_below, undefined, "a page nobody can fill would close the Naturalist deed");
  assert.ok(!QUESTS.some((q) => q.id === SHIFT_QUEST.id));
  for (const r of SHIFT_QUEST.requires) assert.ok(QUESTS.some((q) => q.id === r), r);
  assert.ok(QUESTS.some((q) => q.giver === SHIFT_QUEST.giver));
  assert.equal(SHIFT_QUEST.steps[0].flag, BOSSES.bram.flag);
  assert.equal(SHIFT_QUEST.steps[2].boss, SHIFT_BELOW.id);
});

test("the props are painted and light", () => {
  const buf = readFileSync(new URL("../../../../public/models/shared_shift_story_a.glb", import.meta.url));
  const json = JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
  const names = new Set(json.nodes.map((n: { name: string }) => n.name));
  for (const n of STORY_PARTS) assert.ok(names.has(n), n);
  const tris = json.meshes.reduce((s: number, m: { primitives: { indices: number }[] }) => s + m.primitives.reduce((a, p) => a + json.accessors[p.indices].count / 3, 0), 0);
  assert.ok(tris < 6000, `${tris}`);
  for (const m of json.meshes) for (const p of m.primitives) assert.ok("COLOR_0" in p.attributes);
});

test("the model has every piece, within the boss budget", () => {
  const buf = readFileSync(new URL("../../../../public/models/shared_shift_cage_a.glb", import.meta.url));
  const json = JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
  const names = new Set(json.nodes.map((n: { name: string }) => n.name));
  for (const n of ["frame", "lamps", "drum", "hook", "chain", "cage_b", "crank_post", "crank_wheel"]) assert.ok(names.has(n), n);
  const tris = json.meshes.reduce((s: number, m: { primitives: { indices: number }[] }) => s + m.primitives.reduce((a, p) => a + json.accessors[p.indices].count / 3, 0), 0);
  assert.ok(tris < 12000, `${tris}`);
  for (const m of json.meshes) for (const p of m.primitives) assert.ok("COLOR_0" in p.attributes, "painted: without it the ironwork draws black");
});

/** The rocks round the landing exactly as the mine draws them, in the zone's own coordinates. */
function drawnOre() {
  const root = new THREE.Group();
  seamNodes(root, "mine", (x, z) => mineFloor(x - OX, z));
  const mesh = root.getObjectByName("mining-rock-faces") as THREE.InstancedMesh;
  const p = mesh.geometry.getAttribute("position"), m = new THREE.Matrix4();
  return SEAMS.filter((s) => s.zone === "mine" && s.face)
    .map((s, i) => (mesh.getMatrixAt(i, m), { s, points: Array.from({ length: p.count }, (_, k) => new THREE.Vector3().fromBufferAttribute(p, k).applyMatrix4(m)) }))
    .filter(({ s }) => Math.hypot(s.x - SHIFT_BELOW.x, s.z - SHIFT_BELOW.z) < SHIFT_BELOW.r + 5);
}

test("the camera knows where the drawn ore is", () => {
  const ore = drawnOre();
  assert.ok(ore.length >= 5, `${ore.length} rocks round the landing`);
  let bare = 0, all = 0;
  for (const { points } of ore) for (const v of points) { all++; if (!oreHides(v.x - OX, v.y, v.z)) bare++; }
  assert.equal(bare, 0, `${bare} of ${all} drawn points stand outside what the camera avoids`);
  assert.equal(oreHides(SHIFT_BELOW.x, mineFloor(SHIFT_BELOW.x, SHIFT_BELOW.z) + 1.5, SHIFT_BELOW.z), false, "the middle of the landing is open");
  assert.ok(rackHides(RACK.x, mineFloor(RACK.x, RACK.z) + 1.5, RACK.z), "the tag rack");
  assert.equal(rackHides(-0.6, mineFloor(-0.6, 57) + 1.5, 57), false, "but not the ground before it");
});
