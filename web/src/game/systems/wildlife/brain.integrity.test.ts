import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  WILD_STATES,
  CATCH,
  STALK,
  GUARD,
  RUSH,
  danger,
  sightIn,
  hungerRate,
  bedding,
  noise,
  isCalm,
  makeBrain,
  enter,
  sense,
  apt,
  think,
  fight,
  settle,
  bolt,
  wildSnap,
  readWildSnap,
  type WildState,
  type Senses,
  type Threat,
  type Brain,
  type Rand,
} from "./brain.ts";

import { PROFILES, type Species } from "./species.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** A deterministic PRNG seeded by a counter – good enough for pinning behaviour. */
function seededRand(seed = 0): Rand {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s >>> 0) / 0x100000000;
  };
}

function baseSenses(overrides: Partial<Senses> = {}): Senses {
  return {
    x: 0,
    z: 0,
    homeX: 0,
    homeZ: 0,
    threat: null,
    struck: false,
    kinFleeing: false,
    kinHunting: null,
    pack: 0,
    hp: 1,
    ...overrides,
  };
}

function makeThreat(overrides: Partial<Threat> = {}): Threat {
  return { d: 10, x: 10, z: 0, speed: 3, hp: 1, ...overrides };
}

const ALL_SPECIES: Species[] = Object.keys(PROFILES) as Species[];

// ---------------------------------------------------------------------------
// WILD_STATES constant
// ---------------------------------------------------------------------------

describe("WILD_STATES", () => {
  it("contains exactly the documented states in network order", () => {
    assert.deepStrictEqual(
      [...WILD_STATES],
      ["idle", "graze", "wander", "alert", "investigate", "flee", "hunt", "attack", "rest", "stalk", "feed"],
    );
  });

  it("has no duplicates", () => {
    assert.equal(new Set(WILD_STATES).size, WILD_STATES.length);
  });

  it("readonly is type-level only, not frozen at runtime", () => {
    assert.equal(Object.isFrozen(WILD_STATES), false);
  });
});

// ---------------------------------------------------------------------------
// Exported numeric constants
// ---------------------------------------------------------------------------

describe("exported constants", () => {
  it("CATCH is 1.7", () => assert.equal(CATCH, 1.7));
  it("STALK is 14", () => assert.equal(STALK, 14));
  it("GUARD is 11", () => assert.equal(GUARD, 11));
  it("RUSH is 13", () => assert.equal(RUSH, 13));
  it("CATCH < GUARD < RUSH < STALK", () => {
    assert.ok(CATCH < GUARD);
    assert.ok(GUARD < RUSH);
    assert.ok(RUSH < STALK);
  });
});

// ---------------------------------------------------------------------------
// danger()
// ---------------------------------------------------------------------------

describe("danger()", () => {
  it("returns null when neither threat nor predator", () => {
    assert.equal(danger(baseSenses()), null);
  });

  it("returns threat when no predator", () => {
    const th = makeThreat();
    assert.equal(danger(baseSenses({ threat: th })), th);
  });

  it("returns predator when no threat", () => {
    const pred = makeThreat({ d: 5 });
    assert.equal(danger(baseSenses({ predator: pred })), pred);
  });

  it("returns the nearer of threat and predator", () => {
    const far = makeThreat({ d: 20 });
    const near = makeThreat({ d: 5 });
    assert.equal(danger(baseSenses({ threat: far, predator: near })), near);
    assert.equal(danger(baseSenses({ threat: near, predator: far })), near);
  });

  it("returns threat when distances are equal", () => {
    const a = makeThreat({ d: 10 });
    const b = makeThreat({ d: 10 });
    // b.d < a.d is false when equal, so it returns a (the threat)
    assert.equal(danger(baseSenses({ threat: a, predator: b })), a);
  });
});

// ---------------------------------------------------------------------------
// sightIn()
// ---------------------------------------------------------------------------

describe("sightIn()", () => {
  it("returns full sight with no darkness or foul weather", () => {
    assert.equal(sightIn(100, false, 0, 0), 100);
    assert.equal(sightIn(100, true, 0, 0), 100);
  });

  it("prey sight is reduced by darkness (35% at full night)", () => {
    const v = sightIn(100, false, 1, 0);
    assert.equal(v, 65);
  });

  it("hunter sight is NOT reduced by darkness", () => {
    assert.equal(sightIn(100, true, 1, 0), 100);
  });

  it("foul weather reduces sight for both hunter and prey (30% at full storm)", () => {
    assert.equal(sightIn(100, true, 0, 1), 70);
    assert.equal(sightIn(100, false, 0, 1), 70);
  });

  it("both dark and foul compound multiplicatively for prey", () => {
    // 100 * (1 - 0.35*1) * (1 - 0.3*1) = 100 * 0.65 * 0.7 = 45.5
    const v = sightIn(100, false, 1, 1);
    assert.ok(Math.abs(v - 45.5) < 1e-9);
  });

  it("defaults dark and foul to 0", () => {
    assert.equal(sightIn(50, false), 50);
    assert.equal(sightIn(50, true), 50);
  });
});

// ---------------------------------------------------------------------------
// hungerRate()
// ---------------------------------------------------------------------------

describe("hungerRate()", () => {
  it("is 1 during the day (dark=0)", () => {
    assert.equal(hungerRate(0), 1);
  });

  it("is 2 at full night (dark=1)", () => {
    assert.equal(hungerRate(1), 2);
  });

  it("scales linearly", () => {
    assert.equal(hungerRate(0.5), 1.5);
  });

  it("defaults to 1 when called with no argument", () => {
    assert.equal(hungerRate(), 1);
  });
});

// ---------------------------------------------------------------------------
// bedding()
// ---------------------------------------------------------------------------

describe("bedding()", () => {
  it("returns null in fair daylight", () => {
    assert.equal(bedding(baseSenses({ dark: 0, foul: 0 })), null);
  });

  it("returns null when dark <= 0.6 and foul <= 0.5", () => {
    assert.equal(bedding(baseSenses({ dark: 0.6, foul: 0.5 })), null);
  });

  it("returns sheltering with p=0.6 when foul > 0.5", () => {
    const b = bedding(baseSenses({ foul: 0.8, dark: 0 }));
    assert.ok(b !== null);
    assert.equal(b!.p, 0.6);
    assert.equal(b!.why, "sheltering");
  });

  it("foul takes priority over dark", () => {
    const b = bedding(baseSenses({ foul: 0.9, dark: 0.9 }));
    assert.ok(b !== null);
    assert.equal(b!.why, "sheltering");
  });

  it("returns bedded down with p=0.45 when dark > 0.6 and foul <= 0.5", () => {
    const b = bedding(baseSenses({ dark: 0.8, foul: 0.2 }));
    assert.ok(b !== null);
    assert.equal(b!.p, 0.45);
    assert.equal(b!.why, "bedded down");
  });

  it("uses defaults when dark/foul are undefined", () => {
    // (s.foul ?? 0) > 0.5 → false, (s.dark ?? 0) > 0.6 → false → null
    assert.equal(bedding(baseSenses()), null);
  });
});

// ---------------------------------------------------------------------------
// noise()
// ---------------------------------------------------------------------------

describe("noise()", () => {
  it("returns 2 for speed > 5 (sprinting)", () => {
    assert.equal(noise(6), 2);
    assert.equal(noise(100), 2);
  });

  it("returns 1 for speed > 1.2 and <= 5 (walking)", () => {
    assert.equal(noise(2), 1);
    assert.equal(noise(5), 1);
  });

  it("returns 0.35 for speed <= 1.2 (creeping / standing)", () => {
    assert.equal(noise(1.2), 0.35);
    assert.equal(noise(0), 0.35);
  });

  it("boundary: 5.0 → 1, 5.01 → 2", () => {
    assert.equal(noise(5.0), 1);
    assert.equal(noise(5.01), 2);
  });

  it("boundary: 1.2 → 0.35, 1.21 → 1", () => {
    assert.equal(noise(1.2), 0.35);
    assert.equal(noise(1.21), 1);
  });
});

// ---------------------------------------------------------------------------
// isCalm()
// ---------------------------------------------------------------------------

describe("isCalm()", () => {
  const calm: WildState[] = ["idle", "graze", "wander", "rest", "alert", "feed"];
  const notCalm: WildState[] = ["investigate", "flee", "hunt", "attack", "stalk"];

  for (const s of calm) {
    it(`${s} is calm`, () => assert.equal(isCalm(s), true));
  }
  for (const s of notCalm) {
    it(`${s} is not calm`, () => assert.equal(isCalm(s), false));
  }

  it("covers every WILD_STATE", () => {
    for (const s of WILD_STATES) {
      assert.equal(typeof isCalm(s), "boolean");
    }
  });
});

// ---------------------------------------------------------------------------
// makeBrain()
// ---------------------------------------------------------------------------

describe("makeBrain()", () => {
  for (const sp of ALL_SPECIES) {
    it(`creates a valid brain for ${sp}`, () => {
      const b = makeBrain(sp, seededRand(42));
      assert.equal(b.species, sp);
      assert.equal(b.state, "graze");
      assert.ok(b.t > 0, "timer should be positive");
      assert.equal(b.aware, 0);
      assert.equal(b.move, "stay");
      assert.equal(b.pace, 0);
      assert.equal(b.run, false);
      assert.equal(b.caught, false);
      assert.equal(b.why, "born");
    });
  }

  it("is deterministic for the same seed", () => {
    const a = makeBrain("deer", seededRand(7));
    const b = makeBrain("deer", seededRand(7));
    assert.deepStrictEqual(a, b);
  });

  it("different seeds produce different timers", () => {
    const a = makeBrain("deer", seededRand(1));
    const b = makeBrain("deer", seededRand(999));
    // extremely unlikely to collide
    assert.notEqual(a.t, b.t);
  });

  it("wolf hunger is finite", () => {
    const b = makeBrain("wolf", seededRand(0));
    assert.ok(Number.isFinite(b.hunger));
    assert.ok(b.hunger > 0);
  });

  it("prey hunger is Infinity", () => {
    for (const sp of ALL_SPECIES) {
      if (sp === "wolf") continue;
      const b = makeBrain(sp, seededRand(0));
      assert.equal(b.hunger, Infinity);
    }
  });

  it("zig is either 1 or -1", () => {
    for (let seed = 0; seed < 50; seed++) {
      const b = makeBrain("rabbit", seededRand(seed));
      assert.ok(b.zig === 1 || b.zig === -1);
    }
  });
});

// ---------------------------------------------------------------------------
// enter()
// ---------------------------------------------------------------------------

describe("enter()", () => {
  it("sets state, t, and why", () => {
    const b = makeBrain("deer", seededRand(0));
    enter(b, "flee", 5.5, "test");
    assert.equal(b.state, "flee");
    assert.equal(b.t, 5.5);
    assert.equal(b.why, "test");
  });
});

// ---------------------------------------------------------------------------
// sense()
// ---------------------------------------------------------------------------

describe("sense()", () => {
  it("awareness rises when a threat is within sight", () => {
    const b = makeBrain("deer", seededRand(0));
    const p = PROFILES.deer;
    const th = makeThreat({ d: p.sight * 0.5, speed: 3 });
    b.aware = 0;
    sense(b, p, th, 1);
    assert.ok(b.aware > 0);
  });

  it("awareness fades when no threat", () => {
    const b = makeBrain("deer", seededRand(0));
    b.aware = 0.8;
    sense(b, PROFILES.deer, null, 1);
    assert.ok(b.aware < 0.8);
  });

  it("awareness is clamped to [0, 1]", () => {
    const b = makeBrain("deer", seededRand(0));
    const p = PROFILES.deer;
    // push it very high
    b.aware = 0.99;
    sense(b, p, makeThreat({ d: 1, speed: 10 }), 100);
    assert.ok(b.aware <= 1);
    // push it very low
    b.aware = 0.01;
    sense(b, p, null, 1000);
    assert.ok(b.aware >= 0);
  });

  it("awareness does not rise when threat is beyond sight", () => {
    const b = makeBrain("deer", seededRand(0));
    const p = PROFILES.deer;
    b.aware = 0.5;
    sense(b, p, makeThreat({ d: p.sight + 10, speed: 3 }), 1);
    // should have decayed
    assert.ok(b.aware < 0.5);
  });

  it("louder (faster) threats raise awareness faster", () => {
    const b1 = makeBrain("deer", seededRand(0));
    const b2 = makeBrain("deer", seededRand(0));
    const p = PROFILES.deer;
    sense(b1, p, makeThreat({ d: 10, speed: 0.5 }), 1); // creeping
    sense(b2, p, makeThreat({ d: 10, speed: 6 }), 1);   // sprinting
    assert.ok(b2.aware > b1.aware);
  });
});

// ---------------------------------------------------------------------------
// apt()
// ---------------------------------------------------------------------------

describe("apt()", () => {
  it("returns false with no threat", () => {
    assert.equal(apt(PROFILES.wolf, baseSenses()), false);
  });

  it("returns true when threat is very close (< 4m)", () => {
    const s = baseSenses({ threat: makeThreat({ d: 3 }) });
    assert.equal(apt(PROFILES.wolf, s), true);
  });

  it("returns true when pack >= 2", () => {
    const s = baseSenses({ threat: makeThreat({ d: 50 }), pack: 2 });
    assert.equal(apt(PROFILES.wolf, s), true);
  });

  it("returns true when threat hp < 0.4", () => {
    const s = baseSenses({ threat: makeThreat({ d: 50, hp: 0.3 }) });
    assert.equal(apt(PROFILES.wolf, s), true);
  });

  it("returns true when threat is inside territory", () => {
    const p = PROFILES.wolf;
    const territory = p.territory ?? 0;
    assert.ok(territory > 0, "wolf should have a territory");
    // threat at home
    const s = baseSenses({ threat: makeThreat({ d: 20, x: 0, z: 0 }), homeX: 0, homeZ: 0 });
    assert.equal(apt(p, s), true);
  });

  it("returns false when threat is far, alone, healthy, outside territory", () => {
    const p = PROFILES.wolf;
    const territory = p.territory ?? 0;
    const s = baseSenses({
      threat: makeThreat({ d: 50, hp: 1, x: territory + 100, z: 0 }),
      homeX: 0,
      homeZ: 0,
      pack: 0,
    });
    assert.equal(apt(p, s), false);
  });
});

// ---------------------------------------------------------------------------
// think() – determinism and basic transitions
// ---------------------------------------------------------------------------

describe("think()", () => {
  it("is deterministic for the same seed and inputs", () => {
    const run = (seed: number) => {
      const b = makeBrain("deer", seededRand(seed));
      const s = baseSenses();
      for (let i = 0; i < 20; i++) think(b, s, 0.5, seededRand(seed + i + 100));
      return { ...b };
    };
    assert.deepStrictEqual(run(42), run(42));
  });

  it("deer flees when struck", () => {
    const b = makeBrain("deer", seededRand(0));
    const s = baseSenses({ struck: true });
    think(b, s, 0.1, seededRand(1));
    assert.equal(b.state, "flee");
    assert.ok(b.why.includes("struck"));
  });

  it("deer flees when kinFleeing", () => {
    const b = makeBrain("deer", seededRand(0));
    const s = baseSenses({ kinFleeing: true });
    think(b, s, 0.1, seededRand(1));
    assert.equal(b.state, "flee");
    assert.equal(b.why, "herd");
  });

  it("wolf enters hunt when struck", () => {
    const b = makeBrain("wolf", seededRand(0));
    const s = baseSenses({ struck: true });
    think(b, s, 0.1, seededRand(1));
    assert.equal(b.state, "hunt");
    assert.ok(b.why.includes("struck"));
  });

  it("hunt and attack states are not overwritten by think", () => {
    for (const st of ["hunt", "attack"] as WildState[]) {
      const b = makeBrain("wolf", seededRand(0));
      enter(b, st, 5, "test");
      const s = baseSenses();
      think(b, s, 0.1, seededRand(1));
      assert.equal(b.state, st);
    }
  });

  it("caught is reset to false each think", () => {
    const b = makeBrain("wolf", seededRand(0));
    b.caught = true;
    think(b, baseSenses(), 0.1, seededRand(0));
    assert.equal(b.caught, false);
  });

  it("hunger decreases over time for wolves", () => {
    const b = makeBrain("wolf", seededRand(0));
    const initial = b.hunger;
    think(b, baseSenses(), 1, seededRand(0));
    assert.ok(b.hunger < initial);
  });

  it("hunger decreases faster at night for wolves", () => {
    const b1 = makeBrain("wolf", seededRand(0));
    const b2 = makeBrain("wolf", seededRand(0));
    assert.equal(b1.hunger, b2.hunger);
    think(b1, baseSenses({ dark: 0 }), 1, seededRand(1));
    think(b2, baseSenses({ dark: 1 }), 1, seededRand(1));
    assert.ok(b2.hunger < b1.hunger);
  });

  it("returns the brain object", () => {
    const b = makeBrain("deer", seededRand(0));
    const ret = think(b, baseSenses(), 0.1, seededRand(0));
    assert.equal(ret, b);
  });

  it("rabbit flee uses burst hopping mechanics", () => {
    const b = makeBrain("rabbit", seededRand(0));
    enter(b, "flee", 10, "test");
    const s = baseSenses({ threat: makeThreat({ d: 5 }) });
    // tick enough to see burst toggle
    for (let i = 0; i < 40; i++) think(b, s, 0.1, seededRand(i));
    // at some point hopping should have toggled
    // (we just verify the brain is still in flee and burst is being used)
    assert.equal(b.state, "flee");
  });
});

// ---------------------------------------------------------------------------
// fight(), settle(), bolt()
// ---------------------------------------------------------------------------

describe("fight()", () => {
  it("sets state to attack when swinging", () => {
    const b = makeBrain("wolf", seededRand(0));
    fight(b, true);
    assert.equal(b.state, "attack");
    assert.equal(b.why, "swing");
  });

  it("sets state to hunt when not swinging", () => {
    const b = makeBrain("wolf", seededRand(0));
    fight(b, false);
    assert.equal(b.state, "hunt");
    assert.equal(b.why, "chase");
  });
});

describe("settle()", () => {
  it("enters wander with t=2 and caps awareness", () => {
    const b = makeBrain("wolf", seededRand(0));
    b.aware = 0.9;
    settle(b);
    assert.equal(b.state, "wander");
    assert.equal(b.t, 2);
    assert.ok(b.aware <= 0.3);
    assert.equal(b.why, "home");
  });

  it("accepts a custom why", () => {
    const b = makeBrain("wolf", seededRand(0));
    settle(b, "gave up");
    assert.equal(b.why, "gave up");
  });

  it("does not raise awareness if already below 0.3", () => {
    const b = makeBrain("wolf", seededRand(0));
    b.aware = 0.1;
    settle(b);
    assert.equal(b.aware, 0.1);
  });
});

describe("bolt()", () => {
  it("enters flee with given time", () => {
    const b = makeBrain("deer", seededRand(0));
    bolt(b, 4.5, "ouch");
    assert.equal(b.state, "flee");
    assert.equal(b.t, 4.5);
    assert.equal(b.why, "ouch");
  });

  it("defaults why to 'hurt'", () => {
    const b = makeBrain("deer", seededRand(0));
    bolt(b, 3);
    assert.equal(b.why, "hurt");
  });
});

// ---------------------------------------------------------------------------
// wildSnap() / readWildSnap()
// ---------------------------------------------------------------------------

describe("wildSnap()", () => {
  it("returns the correct index for every state", () => {
    const b = makeBrain("deer", seededRand(0));
    for (let i = 0; i < WILD_STATES.length; i++) {
      b.state = WILD_STATES[i];
      const [ws, _lc] = wildSnap(b, false);
      assert.equal(ws, i);
    }
  });

  it("lc is 1 when carcass is true, 0 when false", () => {
    const b = makeBrain("deer", seededRand(0));
    assert.equal(wildSnap(b, true)[1], 1);
    assert.equal(wildSnap(b, false)[1], 0);
  });
});

describe("readWildSnap()", () => {
  it("round-trips every state through wildSnap → readWildSnap", () => {
    const b = makeBrain("deer", seededRand(0));
    for (const st of WILD_STATES) {
      b.state = st;
      const [ws, lc] = wildSnap(b, false);
      const r = readWildSnap(ws, lc);
      assert.equal(r.state, st);
      assert.equal(r.stripped, true); // lc === 0 → stripped
    }
  });

  it("stripped is false when lc is 1", () => {
    const r = readWildSnap(0, 1);
    assert.equal(r.stripped, false);
  });

  it("returns null state for out-of-range index", () => {
    assert.equal(readWildSnap(999, 0).state, null);
    assert.equal(readWildSnap(-1, 0).state, null);
  });

  it("returns null state for non-integer", () => {
    assert.equal(readWildSnap(1.5, 0).state, null);
    assert.equal(readWildSnap("foo", 0).state, null);
    assert.equal(readWildSnap(null, 0).state, null);
    assert.equal(readWildSnap(undefined, 0).state, null);
  });
});

// ---------------------------------------------------------------------------
// Steer behaviour (via think) – movement fields
// ---------------------------------------------------------------------------

describe("steer via think()", () => {
  it("wander sets move=goal and pace=walk speed", () => {
    const b = makeBrain("deer", seededRand(0));
    enter(b, "wander", 5, "test");
    b.goalX = 100;
    b.goalZ = 100;
    const s = baseSenses();
    think(b, s, 0.01, seededRand(0));
    // if still wandering and far from goal
    if (b.state === "wander") {
      assert.equal(b.move, "goal");
      assert.equal(b.pace, PROFILES.deer.walk);
      assert.equal(b.run, false);
    }
  });

  it("flee sets run=true and pace=1", () => {
    const b = makeBrain("deer", seededRand(0));
    enter(b, "flee", 5, "test");
    const th = makeThreat({ d: 5 });
    const s = baseSenses({ threat: th });
    think(b, s, 0.01, seededRand(0));
    if (b.state === "flee") {
      assert.equal(b.run, true);
      assert.equal(b.pace, 1);
    }
  });

  it("idle/graze/rest/alert/feed set move=stay", () => {
    for (const st of ["idle", "graze", "rest", "alert", "feed"] as WildState[]) {
      const b = makeBrain("deer", seededRand(0));
      enter(b, st, 5, "test");
      const s = baseSenses();
      think(b, s, 0.01, seededRand(0));
      if (b.state === st) {
        assert.equal(b.move, "stay", `${st} should stay`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Profile coverage: every species has required fields
// ---------------------------------------------------------------------------

describe("PROFILES coverage", () => {
  for (const sp of ALL_SPECIES) {
    it(`${sp} has all required profile fields`, () => {
      const p = PROFILES[sp];
      assert.ok(p.sight > 0);
      assert.ok(p.wary > 0);
      assert.ok(Array.isArray(p.graze) && p.graze.length === 2);
      assert.ok(Array.isArray(p.idle) && p.idle.length === 2);
      assert.ok(Array.isArray(p.wander) && p.wander.length === 2);
      assert.ok(Array.isArray(p.alert) && p.alert.length === 2);
      assert.ok(Array.isArray(p.run) && p.run.length === 2);
      assert.ok(Array.isArray(p.rest) && p.rest.length === 2);
      assert.ok(p.roam > 0);
      assert.ok(typeof p.walk === "number" && p.walk > 0);
      assert.ok(typeof p.panic === "number");
      assert.ok(typeof p.flee === "number");
      assert.ok(typeof p.safe === "number");
    });
  }

  it("wolf has hunger, territory, shadow, and feed ranges", () => {
    const p = PROFILES.wolf;
    assert.ok(Array.isArray(p.hunger) && p.hunger!.length === 2);
    assert.ok(typeof p.territory === "number" && p.territory! > 0);
    assert.ok(typeof p.shadow === "number" && p.shadow! > 0);
    assert.ok(Array.isArray(p.feed) && p.feed!.length === 2);
  });
});

// ---------------------------------------------------------------------------
// Long-run invariant: a deer left alone eventually returns to calm states
// ---------------------------------------------------------------------------

describe("long-run invariants", () => {
  it("a deer left alone cycles through calm states", () => {
    const b = makeBrain("deer", seededRand(0));
    const s = baseSenses();
    const seen = new Set<WildState>();
    for (let i = 0; i < 500; i++) {
      think(b, s, 0.5, seededRand(i + 200));
      seen.add(b.state);
    }
    // should never enter combat states without a threat
    assert.ok(!seen.has("hunt"));
    assert.ok(!seen.has("attack"));
    assert.ok(!seen.has("flee"));
    assert.ok(!seen.has("stalk"));
    assert.ok(!seen.has("feed"));
    // should visit at least graze and wander
    assert.ok(seen.has("graze"), "should graze");
    assert.ok(seen.has("wander"), "should wander");
  });

  it("a wolf left alone without quarry stays calm", () => {
    const b = makeBrain("wolf", seededRand(0));
    const s = baseSenses();
    const seen = new Set<WildState>();
    for (let i = 0; i < 500; i++) {
      think(b, s, 0.5, seededRand(i + 300));
      seen.add(b.state);
    }
    assert.ok(!seen.has("hunt"));
    assert.ok(!seen.has("attack"));
    assert.ok(!seen.has("flee"));
  });
});
