import { test } from "node:test";
import assert from "node:assert/strict";
import { addShove, BOSS_TAKES, drive, FALL_DECAY, heft, lungeTravel, onMark, partFrom, reachOf, shove, SHOVE_DECAY, SHOVE_MAX, touch, travel, type Mark } from "./body.ts";
import { Colliders } from "../../world/collide.ts";

const DT = 1 / 60;
const open = { blocked: () => false, resolve: (x: number, z: number) => ({ x, z }) };
const timeTo = (takes: number, from: number, to: number) => {
  const v = { x: from, z: 0 };
  let t = 0;
  while (Math.abs(v.x - to) > 0.01 && t < 5) {
    drive(v, to, 0, takes, DT);
    t += DT;
  }
  return t;
};
/** metres a shove carries a body, frame by frame */
const slide = (speed: number, decay: number) => {
  let d = 0;
  for (let i = 0; i < 240; i++) {
    d += speed * DT;
    speed *= Math.exp(-DT * decay);
  }
  return d;
};

test("movement: no body reaches its pace at once, and a brute takes longer than a wolf to start and to stop", () => {
  const wolf = timeTo(1, 0, 4.5);
  const brute = timeTo(0.3, 0, 4.5);
  assert.ok(wolf > 0.15 && wolf < 0.35, `wolf ${wolf}`);
  assert.ok(brute > wolf * 1.7 && brute < 0.8, `brute ${brute}`);
  assert.ok(timeTo(0.3, 4.5, 0) > timeTo(1, 4.5, 0));
  assert.ok(timeTo(1, 4.5, 0) < wolf, "a body stops quicker than it starts");
  assert.ok(heft(0.3).turn < heft(1).turn);
});

test("movement: the same pace is reached at 20, 60 and 144 frames a second", () => {
  const at = [20, 60, 144].map((fps) => {
    const v = { x: 0, z: 0 };
    for (let i = 0; i < Math.round(fps * 0.15); i++) drive(v, 6, 0, 0.8, 1 / fps);
    return v.x;
  });
  assert.ok(Math.max(...at) - Math.min(...at) < 0.15, at.join(", "));
});

test("collision: a charge at full speed and the worst frame does not pass through a thin fence", () => {
  const col = new Colliders();
  col.box(0, 3, 6, 0.1, 0);
  const g = { blocked: () => false, resolve: (x: number, z: number, r: number) => col.resolve(x, z, r) };
  let p = { x: 0, z: 0 };
  let struck = 0;
  for (let i = 0; i < 40; i++) {
    const o = travel(p, 0, 14 * 0.05, 0.3, g);
    p = o;
    struck = Math.max(struck, o.struck);
  }
  assert.ok(p.z <= 2.7 + 1e-6, `stopped at ${p.z}`);
  assert.ok(struck > 0.9, "and it knows it hit something");
});

test("collision: a body walking into a barred edge at a slant slides along it instead of sticking", () => {
  const g = { blocked: (_x: number, z: number) => z > 2, resolve: open.resolve };
  let p = { x: 0, z: 1.9 };
  for (let i = 0; i < 60; i++) p = travel(p, 3 * DT, 3 * DT, 0.5, g);
  assert.ok(p.x > 2.5, `slid ${p.x}`);
  assert.ok(p.z <= 2, `never over the edge: ${p.z}`);
});

test("collision: foes on one spot part, the light one giving more ground, without a jump", () => {
  const a = { x: 0, z: 0, r: 0.5, takes: 1, id: 1 };
  const b = { x: 0, z: 0, r: 0.8, takes: 0.3, id: 2 };
  let most = 0;
  for (let i = 0; i < 90; i++) {
    const pa = partFrom(a, [b], DT);
    const pb = partFrom(b, [a], DT);
    most = Math.max(most, Math.hypot(pa.x, pa.z));
    a.x += pa.x; a.z += pa.z; b.x += pb.x; b.z += pb.z;
  }
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.2, "they stand clear");
  assert.ok(Math.hypot(a.x, a.z) > 2 * Math.hypot(b.x, b.z), "the light one moved further");
  assert.ok(most <= 4 * DT + 1e-9, "at walking pace");
  assert.deepEqual(partFrom(a, [], DT), { x: 0, z: 0 });
});

test("knock-back: away from the blow, by weight and weapon, and bosses are all but rooted", () => {
  const k = addShove({ x: 0, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 0 }, shove({ heavy: true, takes: 1 }));
  assert.ok(k.x > 0 && Math.abs(k.z) < 1e-9);
  const far = (o: Parameters<typeof shove>[0]) => slide(shove(o), SHOVE_DECAY);
  assert.ok(far({ heavy: true, takes: 1 }) > 1 && far({ heavy: true, takes: 1 }) < 1.4, "a heavy blow moves a wolf about its own length");
  assert.ok(far({ heavy: false, takes: 1 }) < 0.55, "a light one keeps it in reach for the next");
  assert.ok(far({ heavy: true, takes: 0.3 }) < 0.45, "a brute gives half a pace");
  assert.ok(far({ heavy: true, takes: BOSS_TAKES }) < 0.3, "a boss is rocked, not moved");
  assert.ok(shove({ heavy: true, takes: 1, family: "mace" }) > shove({ heavy: true, takes: 1, family: "dagger" }));
  assert.ok(slide(shove({ heavy: true, takes: 1, kills: true }), FALL_DECAY) > far({ heavy: true, takes: 1 }) * 1.5, "a killing blow carries the body");
  const many = { x: 0, z: 0 };
  for (let i = 0; i < 10; i++) addShove(many, { x: -1, z: 0 }, { x: 0, z: 0 }, 6.5);
  assert.ok(Math.hypot(many.x, many.z) <= SHOVE_MAX + 1e-9);
});

test("telegraph: a point is struck if, and only if, it is inside the drawn shape", () => {
  // the same arithmetic as the decal shader in engine/fx.ts, on the quad Decal.show lays down
  const drawn = (m: Mark, p: { x: number; z: number }) => {
    const dx = p.x - m.x, dz = p.z - m.z;
    const right = dx * Math.cos(m.yaw) - dz * Math.sin(m.yaw);
    const ahead = dx * Math.sin(m.yaw) + dz * Math.cos(m.yaw);
    if (m.shape === 2) return Math.abs(right / m.width) <= 1 && ahead / m.size >= 0 && ahead / m.size <= 1;
    const r = Math.hypot(right, ahead) / m.size;
    return r <= 1 && (m.shape === 0 || Math.abs(Math.atan2(right, ahead)) <= m.half);
  };
  for (const shape of [0, 1, 2] as const)
    for (const yaw of [0, 0.7, 2.9, -2]) {
      const m: Mark = { ...reachOf({ shape, size: 2.6, half: 0.6, width: 0.7, lunge: 3, active: 0.2 }, 0.5, false), x: 4, z: -3, yaw };
      let inside = 0;
      for (let i = -40; i <= 40; i++)
        for (let j = -40; j <= 40; j++) {
          const p = { x: m.x + i * 0.11 + 0.003, z: m.z + j * 0.11 + 0.007 };
          if (Math.hypot(p.x - m.x, p.z - m.z) < 0.05) continue; // the cone's very tip has no bearing
          assert.equal(onMark(m, p), drawn(m, p), `shape ${shape} yaw ${yaw} at ${i},${j}`);
          if (onMark(m, p)) inside++;
        }
      assert.ok(inside > 50);
    }
});

test("telegraph: a lunge's lane reaches as far as the lunge carries, and a charge's is as wide as its body strikes", () => {
  assert.equal(lungeTravel(0, 0.3), 0);
  assert.ok(lungeTravel(11, 0.38) > 2.5 && lungeTravel(11, 0.38) < 11 * 0.38);
  const pounce = reachOf({ shape: 2, size: 4.8, width: 0.8, lunge: 11, active: 0.38 }, 0.55, true);
  assert.equal(pounce.width, touch(0.55));
  assert.ok(Math.abs(pounce.size - (lungeTravel(11, 0.38) + touch(0.55))) < 1e-9);
  // an aimed or ground blow stays where it was marked: the lunge adds nothing
  const slam = { shape: 0, size: 2.4, active: 0.25, ground: true } as const;
  assert.equal(reachOf({ ...slam, lunge: 2 }, 0.6, false).size, reachOf({ ...slam, lunge: 0 }, 0.6, false).size);
});
