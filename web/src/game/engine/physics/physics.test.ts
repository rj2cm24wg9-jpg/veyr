import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Colliders } from "../../world/collide.ts";
import { SPEEDS } from "../../content.ts";
import { FixedStep, STEP } from "./step.ts";
import { type Body, type World, fall, firstHit, GRAVITY, lungePush, newBody, Roll, rollTravel, stepBody } from "./controller.ts";
import { dipAt, landing } from "./landing.ts";

const RATES = [20, 30, 60, 120];
const open = (floor: World["floor"] = () => 0): World => ({ floor, blocked: () => false, resolve: (x, z) => ({ x, z }) });
/** plays `secs` of the same inputs at one frame rate */
function play(fps: number, secs: number, w: World, set: (b: Body) => void, speed: (t: number) => number) {
  const b = newBody(0, 0, 0);
  set(b);
  const clock = new FixedStep();
  for (let i = 0; i < Math.round(secs * fps); i++) clock.advance(1 / fps, (h) => void stepBody(b, { x: 0, z: speed(i / fps) }, w, h));
  return b;
}
const close = (got: number[], within: number, what: string) => {
  const by = Math.max(...got) - Math.min(...got);
  assert.ok(by <= within, `${what}: ${got.map((v) => v.toFixed(3)).join(" / ")} is ${(by * 100).toFixed(1)} cm apart`);
};

describe("the same inputs end in the same place at 20, 30, 60 and 120 frames a second", () => {
  const cases: [string, number, (b: Body) => void, (t: number) => number][] = [
    ["run", 1, () => {}, () => SPEEDS.walk],
    ["sprint", 1, () => {}, () => SPEEDS.sprint],
    ["sprint, then stop", 2, () => {}, (t) => (t < 1 ? SPEEDS.sprint : 0)],
    ["knock-back 1", 1, (b) => void (b.kz = 4), () => 0],
    ["knock-back 3", 1, (b) => void (b.kz = 12), () => 0],
  ];
  for (const [name, secs, set, speed] of cases)
    it(name, () => close(RATES.map((f) => play(f, secs, open(), set, speed).z), 0.05, name));

  it("keeps today's distances at 60 frames a second", () => {
    assert.ok(Math.abs(play(60, 1, open(), () => {}, () => SPEEDS.sprint).z - 5.812) < 0.002);
    assert.ok(Math.abs(play(60, 1, open(), (b) => void (b.kz = 12), () => 0).z - 1.436) < 0.002);
  });
  it("a roll covers the same ground, close to today's 2.99 m", () => {
    const d = RATES.map((f) => {
      let z = 0, at = 0;
      while (at < 0.46) z += rollTravel(at, (at += 1 / f), 0.46, 1);
      return z;
    });
    close(d, 0.05, "roll");
    assert.ok(Math.abs(d[2] - 2.986) < 0.03);
  });
  it("a lunge is one push that carries exactly what the old frame-by-frame push did at 60", () => {
    // the old loop, as Game.ts runs it
    const old = (dur: number, hitAt: number, fps: number) => {
      let at = 0, n = 0;
      for (;;) {
        at += 1 / fps;
        if (at >= dur * hitAt * 0.95) n++;
        if (at >= dur * hitAt) return n;
      }
    };
    for (const dur of [0.3, 0.34, 0.38, 0.44, 0.5, 0.6, 0.72, 0.9]) for (const hitAt of [0.3, 0.36, 0.42, 0.5]) assert.equal(lungePush(1.5, dur, hitAt), 1.5 * old(dur, hitAt, 60), `${dur} ${hitAt}`);
    const push = lungePush(2.4, 0.6, 0.3);
    close(RATES.concat(59, 75, 144).map((f) => play(f, 1.2, open(), (b) => void (b.kz = push), () => 0).z), 0.02, "lunge");
  });
  it("a roll run through the clock covers the same ground at any frame rate", () => {
    close(RATES.concat(59, 75, 144, 240).map((fps) => {
      const b = newBody(0, 0, 0), clock = new FixedStep(), roll = new Roll(0.46, 1);
      for (let i = 0; i < fps; i++) clock.advance(1 / fps, (h) => void stepBody(b, { x: 0, z: 0 }, open(), h, roll.done ? undefined : { x: 0, z: roll.next(h) }));
      assert.ok(Math.abs(b.z - 3.0) < 0.02, `${fps}: ${b.z}`);
      return b.z;
    }), 0.01, "roll");
  });
  it("a 4 m fall lands at the same time and place", () => {
    const ledge = open((_x, z) => (z < 1 ? 4 : 0));
    const runs = RATES.map((f) => play(f, 2, ledge, (b) => void (b.y = 4), () => SPEEDS.sprint));
    close(runs.map((b) => b.z), 0.05, "fall z");
    for (const b of runs) assert.deepEqual([b.y, b.vy, b.grounded], [0, 0, true]);
  });
});

describe("nothing solid is passed through", () => {
  const wall = (thick: number, rot = 0) => {
    const col = new Colliders();
    col.box(0, 0, 60, thick, rot);
    return { floor: () => 0, blocked: () => false, resolve: (x: number, z: number, r: number, y: number) => col.resolve(x, z, r, y) } satisfies World;
  };
  for (const [name, v] of [["12 m/s", 12], ["a gallop", 10.8], ["the longest boss lunge", 23.8]] as const)
    it(`${name} into a 0.2 m wall at 20 frames a second`, () => {
      for (let s = 0; s < 100; s++) {
        const b = newBody(0, 0, -0.52 - s / 100);
        const clock = new FixedStep();
        for (let i = 0; i < 40; i++) clock.advance(0.05, (h) => { b.vz = v; stepBody(b, { x: 0, z: v }, wall(0.2), h); });
        assert.ok(b.z < 0, `start ${s}: ended at ${b.z}`);
      }
    });
  it("a boss's knock-back from beside the wall", () => {
    for (let s = 0; s < 100; s++) {
      const b = newBody(0, 0, -0.52 - s / 200);
      b.kz = 14.4;
      const clock = new FixedStep();
      for (let i = 0; i < 20; i++) clock.advance(0.05, (h) => void stepBody(b, { x: 0, z: 0 }, wall(0.2), h));
      assert.ok(b.z < 0);
    }
  });
  it("an ember bolt stops at a 0.14 m fence, and a clear shot does not stop", () => {
    const col = new Colliders();
    col.box(0, 0, 20, 0.14);
    for (const fps of RATES) for (let s = 0; s < 50; s++) {
      let z = -3 - s / 50, struck = false;
      for (let i = 0; i < fps && !struck; i++) {
        const at = firstHit(0, z, 0, 19 / fps, (x, zz) => col.hit(x, zz, 0));
        struck = at !== null;
        z += 19 / fps;
      }
      assert.ok(struck, `${fps} fps, start ${s}`);
    }
    assert.equal(firstHit(0, 1, 0, 5, (x, z) => col.hit(x, z, 0)), null);
  });
});

describe("standing, stepping and falling", () => {
  it("walks up a step it can take and is stopped by one it cannot", () => {
    const step = (h: number) => play(60, 1, open((_x, z) => (z > 1 ? h : 0)), () => {}, () => SPEEDS.walk);
    assert.equal(step(0.5).y, 0.5);
    const b = step(0.7);
    assert.equal(b.y, 0);
    assert.ok(b.z <= 1);
  });
  it("stays on the ground running down stairs and hills", () => {
    for (const floor of [(_x: number, z: number) => -Math.floor(z / 0.2) * 0.3125 * (z > 0 ? 1 : 0), (_x: number, z: number) => -Math.max(0, z)]) {
      const b = newBody(0, 0, 0);
      for (let i = 0; i < 20; i++) {
        stepBody(b, { x: 0, z: 4.2 }, open(floor), STEP);
        assert.ok(b.grounded, `step ${i}`);
      }
    }
  });
  it("slides along ground too steep to climb instead of stopping dead", () => {
    const w: World = { ...open((x) => Math.max(0, x) * 2), steep: (x) => x > 0 };
    const b = newBody(-0.2, 0, 0);
    for (let i = 0; i < 60; i++) stepBody(b, { x: 3, z: 3 }, w, STEP);
    assert.ok(b.y < 0.1 && b.z > 2, `${b.y} ${b.z}`);
  });
  it("does not step up where there is no headroom", () => {
    const w: World = { ...open((_x, z) => (z > 1 ? 0.5 : 0)), ceiling: (_x, z) => (z > 1 ? 1.6 : 9) };
    const b = newBody(0, 0, 0);
    for (let i = 0; i < 60; i++) stepBody(b, { x: 0, z: 4 }, w, STEP);
    assert.ok(b.z <= 1);
  });
  it("lands on the deck below, however thin, and reports how hard", () => {
    const b = newBody(0, 4, 0);
    b.grounded = false;
    let hit = 0;
    // a deck at 1.0: once the feet are under it, the floor is the ground at 0
    const w = open((_x, _z, feet) => (feet + 0.58 >= 1 ? 1 : 0));
    for (let i = 0; i < 90; i++) hit = Math.max(hit, stepBody(b, { x: 0, z: 0 }, w, STEP));
    assert.equal(b.y, 1);
    assert.ok(Math.abs(hit - Math.sqrt(2 * GRAVITY * 3)) < 0.35, String(hit));
  });
  it("the foes' fall is the same whatever the step, up to half a second", () => {
    const at = (h: number) => {
      const b = { y: 30, vy: 0, grounded: false };
      for (let i = 0; i < Math.round(1 / h); i++) fall(b, 0, h);
      return b.y;
    };
    close([at(0.5), at(0.25), at(0.05), at(1 / 60), at(1 / 120)], 0.001, "fall");
    const b = { y: 3, vy: 0, grounded: true };
    for (let i = 0; i < 10; i++) fall(b, 0, 0.5);
    assert.deepEqual(b, { y: 0, vy: 0, grounded: true });
  });
});

describe("traps a body must get out of", () => {
  const step = (b: Body, w: World, n: number, z = 4.2) => { for (let i = 0; i < n; i++) stepBody(b, { x: 0, z }, w, STEP); return b; };
  it("is pushed out of a wall while standing still", () => {
    const col = new Colliders();
    col.box(0, 0, 10, 0.6);
    const w: World = { ...open(), resolve: (x, z, r, y) => col.resolve(x, z, r, y) };
    assert.ok(step(newBody(0, 0, 0.1), w, 1, 0).z > 0.7);
  });
  it("walks off barred ground, out from under a low roof and up out of a steep pit", () => {
    const mid = (z: number) => Math.abs(z) < 0.3;
    for (const w of [
      { ...open(), blocked: (_x: number, z: number) => mid(z) },
      { ...open(), ceiling: (_x: number, z: number) => (mid(z) ? 1.6 : 9) },
      { ...open((_x, z) => Math.abs(z) * 0.8), steep: (_x: number, z: number) => Math.abs(z) < 3 },
    ] satisfies World[]) assert.ok(step(newBody(0, 0, 0), w, 120).z > 3);
  });
  it("is never lifted while it is falling", () => {
    const deck = open((_x, z, feet) => (z >= 1 && z < 6 && feet + 0.58 >= 2 ? 2 : 0));
    for (const h of [3.5, 4, 4.5]) for (let s = 0; s < 40; s++) {
      const b = newBody(0, h, -s / 40);
      b.grounded = false;
      b.vz = 6.4;
      for (let i = 0; i < 80; i++) {
        const y = b.y, falling = b.vy < 0;
        stepBody(b, { x: 0, z: 6.4 }, deck, STEP);
        if (falling) assert.ok(b.y - y <= 0.11, `from ${h} start ${s}: rose ${b.y - y}`);
      }
    }
  });
  it("stays on its feet down one dug block", () => {
    const b = step(newBody(0, 0.5, 0), open((_x, z) => (z < 1 ? 0.5 : 0)), 60);
    assert.deepEqual([b.y, b.grounded], [0, true]);
    const c = newBody(0, 0.5, 0.95);
    stepBody(c, { x: 0, z: 6.4 }, open((_x, z) => (z < 1 ? 0.5 : 0)), STEP);
    for (let i = 0; i < 5; i++) stepBody(c, { x: 0, z: 6.4 }, open((_x, z) => (z < 1 ? 0.5 : 0)), STEP);
    assert.ok(c.grounded);
  });
});

describe("the clock", () => {
  it("never runs more than five steps for one frame, and keeps no debt", () => {
    const c = new FixedStep();
    let n = 0;
    assert.equal(c.advance(1, () => void n++), 5);
    assert.equal(n, 5);
    assert.ok(c.alpha >= 0 && c.alpha <= 1);
    assert.equal(c.advance(0, () => void n++), 0);
  });
  it("is not stopped for good by a bad frame time", () => {
    for (const bad of [NaN, -1, Infinity]) {
      const c = new FixedStep();
      c.advance(bad, () => {});
      let n = 0;
      for (let i = 0; i < 60; i++) c.advance(1 / 60, () => void n++);
      assert.ok(n >= 59 && Number.isFinite(c.alpha), `${bad}: ${n}`);
    }
  });
  it("draws between two steps, so motion on a fast screen is even", () => {
    const c = new FixedStep();
    let prev = 0, now = 0;
    const seen: number[] = [];
    for (let i = 0; i < 144; i++) {
      c.advance(1 / 144, (h) => { prev = now; now += 6 * h; });
      seen.push(prev + (now - prev) * c.alpha);
    }
    for (let i = 4; i < seen.length; i++) assert.ok(Math.abs(seen[i] - seen[i - 1] - 6 / 144) < 1e-6, String(i));
  });
});

describe("landing", () => {
  it("a kerb is nothing, a roof is felt, and it never grows past full", () => {
    assert.equal(landing(Math.sqrt(2 * GRAVITY * 0.4)).strength, 0);
    const roof = landing(Math.sqrt(2 * GRAVITY * 2.5));
    assert.ok(roof.strength > 0.3 && roof.strength < 1 && roof.dust > 0);
    assert.equal(landing(99).strength, 1);
  });
  it("the camera dips, comes back, and stays still with reduced motion", () => {
    assert.equal(dipAt(0, 1, false), 0);
    assert.ok(dipAt(0.08, 1, false) < -0.04);
    assert.equal(dipAt(1, 1, false), 0);
    assert.ok(dipAt(0.08, 1, true) === 0);
  });
});
