import assert from "node:assert/strict";
import { test } from "node:test";
import { CATCH, GUARD, RUSH, STALK, WILD_STATES, apt, bedding, danger, enter, isCalm, makeBrain, noise, hungerRate, readWildSnap, sightIn, think, wildSnap, type Brain, type Senses, type Threat } from "./brain.ts";
import { HABITATS, HARVEST, PROFILES, SERVER_CLAIM_SECONDS, SPECIES, WILD_LIMITS, cadence, isWild, type Species } from "./species.ts";
import { admit, fits, place, respawnDelay, unseen, type Ground } from "./habitat.ts";
import { Carcasses, emitHarvest, onHarvest, roll } from "./harvest.ts";
import { MOB_LOOT, MOB_SPAWNS } from "../../data/world.ts";
import { ZONES } from "../../data/zones.ts";
import { MOB_XP } from "../../data/progression.ts";
import { BEASTS } from "../../data/codex.ts";
import { refuse, type GuardCtx } from "../net/events.ts";

/** A repeatable random source. */
function seq(seed = 7) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const HOME = { x: 0, z: 0 };

function senses(o: Partial<Senses> = {}): Senses {
  return { x: 0, z: 0, homeX: HOME.x, homeZ: HOME.z, threat: null, struck: false, kinFleeing: false, kinHunting: null, pack: 0, hp: 1, ...o };
}

const at = (d: number, speed = 3, hp = 1): Threat => ({ d, x: d, z: 0, speed, hp });

/** Thinks for `secs` seconds at the brain's usual cadence; returns every state it passed through. */
function run(b: Brain, s: Senses | ((t: number) => Senses), secs: number, r = seq()): string[] {
  const seen: string[] = [b.state];
  const dt = WILD_LIMITS.think;
  for (let t = 0; t < secs; t += dt) {
    think(b, typeof s === "function" ? s(t) : s, dt, r);
    if (seen[seen.length - 1] !== b.state) seen.push(b.state);
  }
  return seen;
}

// ------------------------------------------------------------------ behaviour transitions
test("behaviour: alone, a deer cycles through calm states near home and never runs", () => {
  const r = seq(3);
  const b = makeBrain("deer", r);
  const states = new Set(run(b, senses(), 240, r));
  assert.ok(states.has("graze"), "grazes");
  assert.ok(states.has("wander"), "wanders");
  assert.ok(!states.has("flee") && !states.has("alert") && !states.has("hunt"), [...states].join(","));
  for (const s of states) assert.ok(isCalm(s as never) || s === "wander");
});

test("behaviour: a deer notices a walking player, stares, and bolts once it is sure and they are close", () => {
  const r = seq(5);
  const b = makeBrain("deer", r);
  // a walker 20 m off: alert, but not yet running
  const far = run(b, senses({ threat: at(20, 3) }), 6, r);
  assert.ok(far.includes("alert"), far.join(" > "));
  assert.ok(!far.includes("flee"), far.join(" > "));
  // the walker comes on to 10 m: it runs
  const near = run(b, senses({ threat: at(10, 3) }), 8, r);
  assert.ok(near.includes("flee"), near.join(" > "));
  assert.equal(b.move, "away");
  assert.equal(b.run, true);
});

test("behaviour: a sprint startles a deer at once; a creep gets much closer before it looks up", () => {
  const r = seq(9);
  const sprint = makeBrain("deer", r);
  think(sprint, senses({ threat: at(PROFILES.deer.panic - 1, 6.4) }), 0.2, r);
  assert.equal(sprint.state, "flee");
  assert.equal(sprint.why, "startled");
  assert.ok(noise(6.4) > noise(3) && noise(3) > noise(0.5));
  // seconds until a deer is alert, for a creeping and a walking player 15 m off
  const until = (speed: number) => {
    const b = makeBrain("deer", seq(1));
    for (let t = 0; t < 30; t += 0.2) {
      think(b, senses({ threat: at(15, speed) }), 0.2, seq(2));
      if (b.state === "alert" || b.state === "flee") return t;
    }
    return Infinity;
  };
  assert.ok(until(0.6) > until(3) * 2, `creep ${until(0.6)} vs walk ${until(3)}`);
});

test("behaviour: a struck deer runs, and its herd runs with it", () => {
  const r = seq(11);
  const hit = makeBrain("deer", r);
  think(hit, senses({ struck: true }), 0.2, r);
  assert.equal(hit.state, "flee");
  const mate = makeBrain("deer", r);
  think(mate, senses({ kinFleeing: true }), 0.2, r);
  assert.equal(mate.state, "flee");
  assert.equal(mate.why, "herd");
  // with nobody in sight it still heads off somewhere rather than standing
  assert.equal(mate.move, "goal");
  assert.ok(Math.hypot(mate.goalX, mate.goalZ) > 10);
});

test("behaviour: once safe, a deer looks back, then settles back to grazing", () => {
  const r = seq(13);
  const b = makeBrain("deer", r);
  think(b, senses({ struck: true, threat: at(6, 6) }), 0.2, r);
  assert.equal(b.state, "flee");
  const path = run(b, senses(), 40, r);
  assert.ok(path.indexOf("alert") > 0, path.join(" > "));
  assert.ok(path.slice(path.indexOf("alert")).some((s) => s === "graze" || s === "wander" || s === "idle" || s === "rest"), path.join(" > "));
  assert.ok(b.aware < 0.2);
});

test("behaviour: a rabbit freezes when it hears someone, flees in short jinking bursts, then hides", () => {
  const r = seq(17);
  const b = makeBrain("rabbit", r);
  const heard = run(b, senses({ threat: at(10, 3) }), 3, r);
  assert.ok(heard.includes("alert"), heard.join(" > "));
  assert.equal(b.move, "stay", "an alert rabbit holds still");
  think(b, senses({ threat: at(3, 3) }), 0.2, r);
  assert.equal(b.state, "flee");
  // bursts: moving and stopping alternate, and the jink flips side
  const moves: string[] = [];
  const zigs = new Set<number>();
  for (let i = 0; i < 30; i++) {
    think(b, senses({ threat: at(5, 3) }), 0.1, r);
    moves.push(b.move);
    zigs.add(b.zig);
  }
  assert.ok(moves.includes("away") && moves.includes("stay"), moves.join(","));
  assert.equal(zigs.size, 2);
  const after = run(b, senses(), 20, r);
  assert.ok(after.includes("rest"), "hides once safe: " + after.join(" > "));
});

test("behaviour: a lone wolf off its ground watches and shadows a healthy player instead of attacking", () => {
  const r = seq(19);
  const b = makeBrain("wolf", r);
  // the player is 25 m from the den, the wolf 12 m from the player
  const s = senses({ x: 13, threat: { d: 12, x: 25, z: 0, speed: 3, hp: 1 } });
  assert.equal(apt(PROFILES.wolf, s), false);
  const path = run(b, s, 6, r);
  assert.ok(path.includes("alert"), path.join(" > "));
  assert.equal(b.state, "investigate");
  assert.ok(!path.includes("hunt"));
});

test("behaviour: a wolf hunts when it is apt: on its ground, with its pack, at a hurt player, when struck or when a packmate fights", () => {
  const P = PROFILES.wolf;
  const healthyFar = { d: 12, x: 25, z: 0, speed: 3, hp: 1 };
  assert.ok(apt(P, senses({ threat: { d: 8, x: 8, z: 0, speed: 3, hp: 1 } })), "inside its territory");
  assert.ok(apt(P, senses({ threat: healthyFar, pack: 2 })), "with two packmates");
  assert.ok(apt(P, senses({ threat: { ...healthyFar, hp: 0.3 } })), "a hurt player");
  assert.ok(apt(P, senses({ threat: { ...healthyFar, d: 3 } })), "the player walked right up to it");
  const r = seq(23);
  const inside = makeBrain("wolf", r);
  const path = run(inside, senses({ threat: { d: 8, x: 8, z: 0, speed: 3, hp: 1 } }), 6, r);
  assert.deepEqual(path.slice(-2), ["alert", "hunt"], path.join(" > "));
  const struck = makeBrain("wolf", r);
  think(struck, senses({ struck: true }), 0.2, r);
  assert.equal(struck.state, "hunt");
  const joins = makeBrain("wolf", r);
  joins.aware = 0.5;
  think(joins, senses({ threat: healthyFar, kinHunting: { x: 20, z: 0 } }), 0.2, r);
  assert.equal(joins.state, "hunt");
  // a packmate's fight out of sight: it goes to look
  const hears = makeBrain("wolf", r);
  think(hears, senses({ kinHunting: { x: 20, z: 5 } }), 0.2, r);
  assert.equal(hears.state, "investigate");
  assert.deepEqual([hears.goalX, hears.goalZ], [20, 5]);
});

test("behaviour: a shadowing wolf never follows far from its den", () => {
  const r = seq(29);
  const b = makeBrain("wolf", r);
  b.state = "investigate";
  b.aware = 0.8;
  b.t = 5;
  think(b, senses({ x: PROFILES.wolf.safe + 5, threat: { d: 12, x: PROFILES.wolf.safe + 17, z: 0, speed: 3, hp: 1 } }), 0.2, r);
  assert.notEqual(b.state, "investigate");
  assert.notEqual(b.state, "hunt");
});

test("behaviour: every state of the machine is reachable and has a stable network index", () => {
  assert.deepEqual([...WILD_STATES], ["idle", "graze", "wander", "alert", "investigate", "flee", "hunt", "attack", "rest", "stalk", "feed"]);
  const seen = new Set<string>();
  for (const sp of SPECIES) {
    for (let seed = 1; seed < 40; seed++) {
      const r = seq(seed);
      const b = makeBrain(sp, r);
      run(b, (t) => senses({ threat: t > 60 && t < 90 ? at(30 - (t - 60), t % 7 < 2 ? 6 : 2) : null, struck: t > 95 && t < 95.3 }), 140, r).forEach((s) => seen.add(s));
    }
  }
  // hunt and attack are entered by the foe's combat code (fight()); the rest by the brain alone
  // stalk and feed need prey in sight (LIVING-01 tests below)
  for (const s of WILD_STATES) if (s !== "attack" && s !== "stalk" && s !== "feed") assert.ok(seen.has(s), "never reached " + s);
});

// ------------------------------------------------------------------ spawning and population
test("spawning: every wild spawn is in a land its kind lives in, outdoors, and within the population caps", () => {
  const wild = MOB_SPAWNS.filter(([, k]) => isWild(k));
  assert.ok(wild.some(([, k]) => k === "rabbit") && wild.some(([, k]) => k === "deer") && wild.some(([, k]) => k === "wolf"));
  for (const [key, k, , , zone] of wild) {
    assert.ok(HABITATS[k as Species].zones.includes(zone), `${key}: ${k} does not live in ${zone}`);
    assert.equal(ZONES[zone].indoor, false, key + " is indoors");
  }
  const ok = admit(MOB_SPAWNS);
  for (const [key, k] of MOB_SPAWNS) if (!isWild(k)) assert.ok(ok.has(key), "every other foe is always placed: " + key);
  const per = new Map<string, number>();
  for (const [key, k, , , zone] of wild) if (ok.has(key)) per.set(zone + k, (per.get(zone + k) ?? 0) + 1);
  for (const [zk, n] of per) {
    const k = SPECIES.find((s) => zk.endsWith(s))!;
    assert.ok(n <= HABITATS[k].cap, `${zk}: ${n} > ${HABITATS[k].cap}`);
  }
  // keys are unique (the realm remembers deaths by key)
  assert.equal(new Set(MOB_SPAWNS.map((s) => s[0])).size, MOB_SPAWNS.length);
});

test("population: caps are enforced in data order and scale with the configured limit", () => {
  const many = Array.from({ length: 20 }, (_, i) => ["x" + i, "rabbit", i, 0, "over"] as const);
  const full = admit(many);
  assert.equal(full.size, HABITATS.rabbit.cap);
  assert.ok(full.has("x0") && !full.has("x19"));
  const half = admit(many, { ...WILD_LIMITS, population: 0.5 });
  assert.equal(half.size, Math.floor(HABITATS.rabbit.cap / 2));
  // a kind out of its habitat is never placed; indoor lands never hold wild animals
  assert.equal(admit([["c1", "rabbit", 0, 0, "castle"]]).size, 0);
  assert.equal(admit([["k1", "wolf", 0, 0, "kennel"]]).size, 0);
});

test("respawn: never sooner than the realm's claim window, and never where someone would see it appear", () => {
  for (const sp of SPECIES) {
    assert.ok(respawnDelay(sp) >= SERVER_CLAIM_SECONDS, sp);
    assert.ok(HARVEST[sp].keeps > 0);
  }
  const at0 = { x: 0, z: 0, zone: "over" };
  assert.equal(unseen("deer", at0, [{ x: 10, z: 0, zone: "over" }]), false);
  assert.equal(unseen("deer", at0, [{ x: 10, z: 0, zone: "kingdom" }]), true, "a player in another land does not count");
  assert.equal(unseen("deer", at0, [{ x: HABITATS.deer.unseen + 1, z: 0, zone: "over" }]), true);
});

function ground(o: Partial<Ground> = {}): Ground {
  return { indoor: false, groundAt: () => 0, blocked: () => false, solid: () => false, ...o };
}

test("spawning: an animal is never placed in water, inside a building or wall, under a roof, on a cliff or indoors", () => {
  const r = seq(31);
  assert.deepEqual(place("deer", 5, 5, ground(), 0.5, r), { x: 5, z: 5 });
  assert.equal(place("deer", 5, 5, ground({ indoor: true }), 0.5, r), null);
  // a house on the spawn point: it is moved outside the walls
  const house = (x: number, z: number) => Math.abs(x - 5) < 2 && Math.abs(z - 5) < 2;
  const out = place("deer", 5, 5, ground({ solid: house }), 0.5, r)!;
  assert.ok(out && !house(out.x, out.z));
  // water, a village roof and a cliff all refuse the spot
  assert.equal(fits(ground({ blocked: () => true }), 0, 0, 0.5), false);
  assert.equal(fits(ground({ sheltered: () => true }), 0, 0, 0.5), false);
  assert.equal(fits(ground({ groundAt: (x) => x * 2 }), 0, 0, 0.5), false);
  assert.equal(fits(ground({ groundAt: () => NaN }), 0, 0, 0.5), false, "no ground at all (under the map)");
  // nowhere fits: it waits rather than standing somewhere wrong
  assert.equal(place("rabbit", 0, 0, ground({ blocked: () => true }), 0.25, r), null);
  // a fresh life is scattered round the old home, not stood up on the same spot
  const again = place("rabbit", 0, 0, ground(), 0.25, r, false)!;
  assert.ok(Math.hypot(again.x, again.z) > 0.5 && Math.hypot(again.x, again.z) < HABITATS.rabbit.scatter * 2.1);
});

// ------------------------------------------------------------------ hunting and harvesting: exactly once
test("harvest: a carcass is claimed once; a second press, a double tap or a peer's dressing cannot claim it again", () => {
  const c = new Carcasses();
  c.fall("d1", "deer", 0, true);
  assert.equal(c.ready("d1", 1), true);
  assert.equal(c.begin("d1", 1), true);
  assert.equal(c.begin("d1", 1.1), false, "a claim already on its way");
  c.settle("d1", true);
  assert.equal(c.state("d1"), "taken");
  assert.equal(c.begin("d1", 2), false);
  assert.equal(c.ready("d1", 2), false);
  // a failed request may be tried again (the realm paid nothing)
  c.fall("d2", "deer", 0, false);
  assert.equal(c.begin("d2", 1), true);
  c.settle("d2", false);
  assert.equal(c.begin("d2", 2), true);
  // another player dressed it first
  c.fall("r1", "rabbit", 0, false);
  c.taken("r1");
  assert.equal(c.begin("r1", 1), false);
  // falling again while dressed does not reopen it; only a new life does
  c.fall("d1", "deer", 3, true);
  assert.equal(c.state("d1"), "taken");
  c.clear("d1");
  c.fall("d1", "deer", 300, false);
  assert.equal(c.begin("d1", 301), true);
});

test("harvest: an undressed carcass spoils; its hunter's claim is settled for them, others simply lose it", () => {
  const c = new Carcasses();
  c.fall("w1", "wolf", 0, true);
  c.fall("w2", "wolf", 0, false);
  assert.deepEqual(c.spoil(HARVEST.wolf.keeps - 1), []);
  assert.deepEqual(c.spoil(HARVEST.wolf.keeps + 1), ["w1"]);
  assert.equal(c.state("w2"), "spoiled");
  assert.equal(c.begin("w1", HARVEST.wolf.keeps + 1), false, "past keeping it cannot be knelt for");
  assert.equal(c.begin("w1", HARVEST.wolf.keeps + 1, true), true, "but the hunter's claim is settled");
  c.settle("w1", true);
  assert.deepEqual(c.spoil(1e6), []);
  // the hunter's word arrives after the carcass was seen
  c.fall("d9", "deer", 0, false);
  c.claimHunter("d9");
  assert.deepEqual(c.spoil(1e6), ["d9"]);
});

/**
 * Two clients against one realm that behaves like vm_loot: the first claim of a life pays, every
 * later one answers dup. The harv event lets the other client drop its prompt.
 */
test("multiplayer: two players dressing one carcass at once are paid exactly once between them", async () => {
  const dead = new Set<string>();
  const paid: Record<string, number> = {};
  const realm = async (who: string, key: string) => {
    await new Promise((r) => setTimeout(r, Math.random() * 5));
    if (dead.has(key)) return { dup: true, drops: [] as { item: string; n: number }[] };
    dead.add(key);
    const drops = roll(MOB_LOOT.deer, seq(3)).map((s) => ({ item: s.id, n: s.n }));
    for (const d of drops) paid[who + d.item] = (paid[who + d.item] ?? 0) + d.n;
    return { dup: false, drops };
  };
  const clients = ["a", "b"].map((who) => ({ who, c: new Carcasses(), got: 0, dups: 0 }));
  for (const k of clients) k.c.fall("d1", "deer", 0, k.who === "a");
  const dress = async (k: (typeof clients)[number]) => {
    // both press dress twice, quickly
    const tries = [0, 1].map(async () => {
      if (!k.c.begin("d1", 1)) return;
      const r = await realm(k.who, "d1");
      k.c.settle("d1", true);
      for (const o of clients) if (o !== k) o.c.taken("d1");
      if (r.dup) k.dups++;
      else k.got++;
    });
    await Promise.all(tries);
  };
  await Promise.all(clients.map(dress));
  assert.equal(clients.reduce((a, k) => a + k.got, 0), 1, "one payout in total");
  for (const k of clients) assert.equal(k.c.state("d1"), "taken");
  const owners = new Set(Object.keys(paid).map((k) => k[0]));
  assert.equal(owners.size, 1);
});

test("harvest: meat, hide and bone, from the existing materials, in the stack shape the inventory uses", () => {
  for (const sp of SPECIES) {
    const table = MOB_LOOT[sp];
    assert.ok(table.length > 0, sp);
    for (const [id, n, ch] of table) {
      assert.ok(["mat_meat", "mat_leather", "mat_bone"].includes(id), `${sp}: ${id}`);
      assert.ok(n > 0 && ch > 0 && ch <= 1);
    }
    assert.ok(table.some(([id]) => id === "mat_meat"), sp + " gives meat");
  }
  // deer and rabbit always give meat (chance 1)
  for (const sp of ["deer", "rabbit"]) assert.ok(MOB_LOOT[sp].some(([id, , ch]) => id === "mat_meat" && ch === 1));
  assert.deepEqual(roll([["mat_meat", 2, 1], ["mat_bone", 1, 0]], seq()), [{ id: "mat_meat", n: 2 }]);
  for (const sp of SPECIES) {
    // rabbits are food, not foes: no experience (and the filed campaign balance is unchanged)
    assert.ok(sp === "rabbit" ? MOB_XP[sp] === 0 : MOB_XP[sp] > 0, "experience for " + sp);
    assert.ok(BEASTS[sp], "the bestiary knows " + sp);
  }
});

test("harvest: listeners (a survival system) hear each harvest, and one failing listener cannot stop the rest", () => {
  const got: string[] = [];
  const off1 = onHarvest(() => {
    throw new Error("boom");
  });
  const off2 = onHarvest((e) => got.push(`${e.key}:${e.species}:${e.how}:${e.stacks.map((s) => s.id + "x" + s.n).join("+")}`));
  emitHarvest({ key: "r1", species: "rabbit", stacks: [{ id: "mat_meat", n: 1 }], how: "dress" });
  off1();
  off2();
  emitHarvest({ key: "r2", species: "rabbit", stacks: [], how: "dress" });
  assert.deepEqual(got, ["r1:rabbit:dress:mat_meatx1"]);
});

// ------------------------------------------------------------------ multiplayer sync
test("sync: wild state and carcass travel in the foe snapshot and read back; unknown values are ignored", () => {
  const b = makeBrain("deer", seq());
  for (const s of WILD_STATES) {
    b.state = s;
    const [ws, lc] = wildSnap(b, true);
    assert.deepEqual(readWildSnap(ws, lc), { state: s, stripped: false });
  }
  assert.deepEqual(readWildSnap(wildSnap(b, false)[0], 0).stripped, true);
  assert.deepEqual(readWildSnap(99, undefined), { state: null, stripped: false });
  assert.deepEqual(readWildSnap(undefined, undefined), { state: null, stripped: false }, "an older runner sends no wild fields");
  // the snapshot is JSON: absent aim fields travel as null and the wild fields keep their place
  const sn = JSON.parse(JSON.stringify(["d1", 1, 2, 0, 0, 20, -1, 0, 6, null, null, ...wildSnap(b, true)]));
  assert.equal(sn.length, 13);
  assert.equal(readWildSnap(sn[11], sn[12]).state, b.state);
});

test("sync: a carcass may only be reported dressed by someone standing by it", () => {
  const ctx = (sx: number, zone = "over"): GuardCtx => ({
    me: "me", runner: "r", self: { x: 0, z: 0, zone: "over" },
    sender: { x: sx, z: 0, zone, swingAgo: 1e9, castAgo: 1e9, channelAgo: 1e9 },
    foe: (k) => (k === "d1" ? { x: 0, z: 0, r: 0.5 } : null), parryOpen: () => false,
  });
  assert.equal(refuse({ k: "harv", m: "d1" }, "p", ctx(2)), null);
  assert.equal(refuse({ k: "harv", m: "d1" }, "p", ctx(30)), "too far");
  assert.equal(refuse({ k: "harv", m: "d1" }, "p", ctx(2, "kingdom")), "not here");
  assert.equal(refuse({ k: "harv", m: "zz" }, "p", ctx(2)), "not here");
});

// ------------------------------------------------------------------ performance and regression
test("performance: calm, distant animals update less often; anything running or fighting every frame", () => {
  assert.equal(cadence(10, true), 0);
  assert.equal(cadence(WILD_LIMITS.near + 1, true), WILD_LIMITS.mid);
  assert.equal(cadence(WILD_LIMITS.far + 1, true), WILD_LIMITS.distant);
  assert.equal(cadence(WILD_LIMITS.far + 1, false), 0);
  assert.equal(cadence(500, true, { ...WILD_LIMITS, distant: 1 }), 1, "limits are configurable");
  assert.equal(isCalm("investigate"), false, "a shadowing wolf is never throttled");
  assert.equal(isCalm("graze") && isCalm("rest") && isCalm("alert"), true);
});

test("performance: a thousand animals thinking for a minute of game time stays cheap", () => {
  const r = seq(41);
  const brains = Array.from({ length: 1000 }, (_, i) => makeBrain(SPECIES[i % 3], r));
  const t0 = performance.now();
  for (let step = 0; step < 300; step++) for (const [i, b] of brains.entries()) think(b, senses({ threat: i % 5 ? null : at(12, 3) }), 0.2, r);
  const ms = performance.now() - t0;
  assert.ok(ms < 2500, `${ms.toFixed(0)} ms for 300k thoughts`);
});

test("regression: wild animals keep their old kinds' network places; the rabbit is appended", async () => {
  // MOB_KINDS lives in play/mobs.ts (three.js); read its order from the source instead of importing it
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../play/mobs.ts", import.meta.url), "utf8");
  const list = src.split("export const MOB_KINDS: MobKind[] = [")[1].split("];")[0];
  const kinds = [...list.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  assert.equal(kinds[0], "wolf");
  assert.equal(kinds[6], "deer");
  assert.equal(kinds[27], "rabbit");
  // AI-02 appended the Warlord (it was missing, so its snapshots sent kind -1)
  assert.equal(kinds[28], "warlord");
  // NIGHT-01 appended its creatures after it, in this order
  assert.deepEqual(kinds.slice(29, 40), ["spider", "spiderling", "broodmother", "warg", "gravewolf", "bear", "bat", "ooze", "oozeling", "skel_archer", "wraith"]);
  // and CAVES-01 its own after those
  assert.deepEqual(kinds.slice(40), ["cave_spider", "cave_bat"]);
  assert.equal(new Set(kinds).size, kinds.length);
});

// ------------------------------------------------------------------ LIVING-01: predators hunt prey
test("living: a hungry wolf with prey in sight stalks it, creeping then rushing, and feeds on a catch", () => {
  const r = seq(11);
  const b = makeBrain("wolf", r);
  b.hunger = 0;
  enter(b, "idle", 5, "test");
  let d = 24;
  think(b, senses({ quarry: { x: d, z: 0, d } }), 0.2, r);
  assert.equal(b.state, "stalk");
  assert.equal(b.move, "goal");
  assert.equal(b.run, false, "creeps while far off");
  d = RUSH - 1;
  think(b, senses({ quarry: { x: d, z: 0, d } }), 0.2, r);
  assert.equal(b.run, true, "rushes once close");
  d = CATCH - 0.2;
  think(b, senses({ quarry: { x: d, z: 0, d } }), 0.2, r);
  assert.equal(b.caught, true);
  assert.equal(b.state, "feed");
  assert.ok(b.hunger >= PROFILES.wolf.hunger![0], "fed: not hungry again for minutes");
  think(b, senses(), 0.2, r);
  assert.equal(b.caught, false, "the catch is signalled for one thought only");
  assert.equal(b.move, "stay");
});

test("living: a wolf that is not hungry, is hurt, or has a player to mind leaves prey alone", () => {
  const r = seq(12);
  const q = { x: 10, z: 0, d: 10 };
  const fed = makeBrain("wolf", r);
  fed.hunger = 100;
  assert.ok(!run(fed, senses({ quarry: q }), 30, r).includes("stalk"));
  const hurt = makeBrain("wolf", r);
  hurt.hunger = 0;
  assert.ok(!run(hurt, senses({ quarry: q, hp: 0.3 }), 30, r).includes("stalk"));
  const watched = makeBrain("wolf", r);
  watched.hunger = 0;
  const seen = run(watched, senses({ quarry: q, threat: at(8, 3) }), 10, r);
  assert.ok(!seen.includes("stalk") || seen.indexOf("alert") > seen.indexOf("stalk"), seen.join(" > "));
  assert.notEqual(watched.state, "stalk");
});

test("living: a stalk is given up after a while and the wolf does not try again at once", () => {
  const r = seq(13);
  const b = makeBrain("wolf", r);
  b.hunger = 0;
  enter(b, "idle", 5, "test");
  const far = senses({ quarry: { x: 20, z: 0, d: 20 } });
  think(b, far, 0.2, r);
  assert.equal(b.state, "stalk");
  run(b, far, STALK + 1, r);
  assert.notEqual(b.state, "stalk");
  assert.ok(b.hunger > 10, "a failed hunt leaves it waiting before the next");
});

test("living: a feeding wolf ignores a distant player but fights one who comes for its kill", () => {
  const r = seq(14);
  const b = makeBrain("wolf", r);
  enter(b, "feed", 20, "test");
  b.aware = 1;
  think(b, senses({ threat: at(GUARD + 6, 1) }), 0.2, r);
  assert.equal(b.state, "feed");
  think(b, senses({ threat: at(GUARD - 2, 1) }), 0.2, r);
  assert.equal(b.state, "hunt");
  assert.equal(b.why, "guarding its kill");
});

test("living: prey bolt from a running wolf, and run away from the wolf rather than a farther player", () => {
  const r = seq(15);
  for (const sp of ["deer", "rabbit"] as const) {
    const b = makeBrain(sp, r);
    const wolf: Threat = { d: PROFILES[sp].flee - 1, x: -(PROFILES[sp].flee - 1), z: 0, speed: 6, hp: 1 };
    const s = senses({ predator: wolf, threat: at(25, 1) });
    think(b, s, 0.2, r);
    assert.equal(b.state, "flee", sp);
    assert.equal(b.why, "hunted");
    assert.equal(danger(s), wolf);
  }
  // a wolf merely walking by at a distance is watched, not fled from at once
  const calm = makeBrain("deer", r);
  think(calm, senses({ predator: { d: 22, x: 22, z: 0, speed: 1, hp: 1 } }), 0.2, r);
  assert.notEqual(calm.state, "flee");
});

test("living: the new states are appended to the network order, never inserted", () => {
  assert.deepEqual(WILD_STATES.slice(0, 9), ["idle", "graze", "wander", "alert", "investigate", "flee", "hunt", "attack", "rest"]);
  assert.deepEqual(WILD_STATES.slice(9), ["stalk", "feed"]);
  assert.equal(isCalm("stalk"), false, "a stalking wolf updates every frame");
});

// ------------------------------------------------------------------ LIVING-02: night and weather

test("LIVING-02: prey see less far in the dark, a wolf does not, and foul weather shortens every animal's sight", () => {
  assert.equal(sightIn(30, false), 30);
  assert.equal(sightIn(30, true, 1), 30);
  assert.ok(Math.abs(sightIn(30, false, 1) - 19.5) < 1e-9);
  assert.ok(Math.abs(sightIn(30, true, 0, 1) - 21) < 1e-9);
  assert.ok(sightIn(30, false, 1, 1) < sightIn(30, false, 1, 0));
  // never blind: the worst sky still leaves an animal some sight
  assert.ok(sightIn(30, false, 1, 1) > 30 * 0.4);
});

test("LIVING-02: a wolf grows hungry twice as fast at night", () => {
  assert.equal(hungerRate(), 1);
  assert.equal(hungerRate(1), 2);
  const day = makeBrain("wolf", seq(3));
  const night = makeBrain("wolf", seq(3));
  day.hunger = night.hunger = 100;
  think(day, senses(), 1, seq(5));
  think(night, senses({ dark: 1 }), 1, seq(5));
  assert.equal(day.hunger, 99);
  assert.equal(night.hunger, 98);
});

test("LIVING-02: calm prey bed down at night and shelter from foul weather; a fair day changes nothing", () => {
  assert.equal(bedding(senses()), null);
  assert.equal(bedding(senses({ dark: 0.5, foul: 0.4 })), null);
  assert.equal(bedding(senses({ dark: 1 }))?.why, "bedded down");
  assert.equal(bedding(senses({ dark: 1, foul: 0.9 }))?.why, "sheltering");
  const rests = (o: Partial<Senses>) => {
    let n = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const r = seq(seed);
      const b = makeBrain("deer", r);
      enter(b, "idle", 0, "test");
      think(b, senses(o), 0.5, r);
      if (b.state === "rest") n++;
    }
    return n;
  };
  const day = rests({});
  const night = rests({ dark: 1 });
  const storm = rests({ foul: 1 });
  assert.ok(night > day + 10, `night ${night} vs day ${day}`);
  assert.ok(storm > night, `storm ${storm} vs night ${night}`);
});

test("LIVING-02: a bedded animal still runs from a hunter, and a wolf never beds down for the weather", () => {
  const r = seq(11);
  const deer = makeBrain("deer", r);
  enter(deer, "rest", 30, "bedded down");
  for (let i = 0; i < 12 && deer.state !== "flee"; i++) think(deer, senses({ dark: 1, threat: at(4, 6) }), 0.5, r);
  assert.equal(deer.state, "flee");
  for (let seed = 1; seed <= 40; seed++) {
    const rr = seq(seed);
    const w = makeBrain("wolf", rr);
    enter(w, "idle", 0, "test");
    think(w, senses({ dark: 1, foul: 1 }), 0.5, rr);
    assert.ok(w.why !== "sheltering" && w.why !== "bedded down");
  }
});
