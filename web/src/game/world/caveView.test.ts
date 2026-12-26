import assert from "node:assert/strict";
import test from "node:test";
import { CAVES, caveLayout } from "../data/caves.ts";
import { fbm } from "../engine/noise.ts";
import { vault, wallDistanceField } from "./caveField.ts";
import { clearView, lowRoof, type CaveRock } from "./caveView.ts";

/** The rock of a cave as cave.ts raises it on Low (grid of 1 m). */
function rockOf(def: (typeof CAVES)[number]) {
  const L = caveLayout(def), B = L.bounds, pad = 3, x0 = B.minX - pad, z0 = B.minZ - pad;
  const nx = Math.ceil(B.maxX - B.minX + pad * 2) + 1, nz = Math.ceil(B.maxZ - B.minZ + pad * 2) + 1;
  const dist = wallDistanceField(nx, nz, 1, (i, j) => L.inside(x0 + i, z0 + j));
  const wall = (x: number, z: number) => {
    const fx = Math.max(0, Math.min(nx - 1.001, x - x0)), fz = Math.max(0, Math.min(nz - 1.001, z - z0));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = dist[j * nx + i], b = dist[j * nx + i + 1], c = dist[(j + 1) * nx + i], d = dist[(j + 1) * nx + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const roof = (x: number, z: number) => {
    const lumpy = (fbm(x * 0.21 + def.seed, z * 0.21 - def.seed, 3) - 0.5) * 1.5 + (fbm(x * 0.9 + 7, z * 0.9, 2) - 0.5) * 0.45;
    const h = vault(wall(x, z), L.headroom(x, z));
    return L.floor(x, z) + h + lumpy * Math.max(0, Math.min(1, (h - 1.2) / 2.5));
  };
  // and as it is drawn: flat triangles between shaken grid points (cave.ts, P and build)
  const kept = new Map<number, [number, number, number]>();
  const corner = (i: number, j: number) => {
    const k = j * 4096 + i, had = kept.get(k);
    if (had) return had;
    const lx = x0 + i, lz = z0 + j;
    const x = lx + (fbm(lx * 0.7 + 31 + def.seed, lz * 0.7, 2) - 0.5) * 0.7, z = lz + (fbm(lx * 0.7, lz * 0.7 + 47 + def.seed, 2) - 0.5) * 0.7;
    const p: [number, number, number] = [x, roof(x, z), z];
    kept.set(k, p);
    return p;
  };
  const drawn = (x: number, z: number) => {
    let low = Infinity;
    const ci = Math.floor(x - x0), cj = Math.floor(z - z0);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const a = corner(i, j), b = corner(i + 1, j), c = corner(i, j + 1), d = corner(i + 1, j + 1);
      for (const [p, q, r] of [[a, b, c], [b, d, c]]) {
        const D = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2]);
        const u = ((q[2] - r[2]) * (x - r[0]) + (r[0] - q[0]) * (z - r[2])) / D, v = ((r[2] - p[2]) * (x - r[0]) + (p[0] - r[0]) * (z - r[2])) / D;
        if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) low = Math.min(low, u * p[1] + v * q[1] + (1 - u - v) * r[1]);
      }
    }
    return low;
  };
  return { L, drawn, rock: { floor: L.floor, roof: lowRoof(roof, B) } satisfies CaveRock };
}

/** The camera's boom as Game.ts wants it: 5.4 m back and a little up, half a metre over the shoulder. */
const wanted = (head: { x: number; y: number; z: number }, yaw: number, pitch: number) => ({
  x: head.x - Math.sin(yaw) * Math.cos(pitch) * 5.4 - Math.cos(yaw) * 0.45,
  y: head.y + Math.sin(pitch) * 5.4,
  z: head.z - Math.cos(yaw) * Math.cos(pitch) * 5.4 + Math.sin(yaw) * 0.45,
});
/** How far the sight line from head to eye goes into the roof as drawn, at worst. */
const buried = (head: { x: number; y: number; z: number }, eye: { x: number; y: number; z: number }, drawn: CaveRock["roof"], steps = 40) => {
  let worst = -Infinity;
  for (let k = 1; k <= steps; k++) {
    const t = k / steps, x = head.x + (eye.x - head.x) * t, z = head.z + (eye.z - head.z) * t;
    worst = Math.max(worst, head.y + (eye.y - head.y) * t - drawn(x, z));
  }
  return worst;
};

test("looking back at Rimefall's way out, the camera used to stand in the rock and now does not", () => {
  const { L, rock, drawn } = rockOf(CAVES.find((c) => c.id === "cave_rimefall")!);
  const head = { x: 0, y: L.floor(0, 9) + 1.55, z: 9 }, want = wanted(head, Math.PI, 0.216);
  assert.ok(buried(head, want, drawn) > 0, "the old place is behind rock");
  const eye = clearView(head, { ...want }, rock);
  assert.ok(buried(head, eye, drawn) < 0);
});

test("in every cave, wherever you can stand and whichever way you look, no rock is between you and the camera", () => {
  for (const def of CAVES) {
    const { L, rock, drawn } = rockOf(def), B = L.bounds;
    let spots = 0, close = 0;
    for (let x = B.minX; x <= B.maxX; x += 2.3) for (let z = Math.max(0, B.minZ); z <= B.maxZ; z += 2.3) {
      if (!L.inside(x, z) || drawn(x, z) < L.floor(x, z) + 1.6) continue;
      const head = { x, y: L.floor(x, z) + 1.55, z };
      for (let a = 0; a < 8; a++) for (const pitch of [0.05, 0.3, 0.8]) {
        const eye = clearView(head, wanted(head, a * Math.PI / 4, pitch), rock);
        spots++;
        assert.ok(buried(head, eye, drawn, 16) <= 0, `${def.id}: rock in the way at ${x.toFixed(1)}, ${z.toFixed(1)} facing ${a * 45}`);
        assert.ok(Math.hypot(eye.x - x, eye.z - z) < 0.01 || eye.y >= rock.floor(eye.x, eye.z) + 0.3, `${def.id}: camera in the floor`);
        if (Math.hypot(eye.x - x, eye.z - z) < 1.2) close++;
      }
    }
    assert.ok(spots > 500, `${def.id}: ${spots}`);
    assert.ok(close / spots < 0.35, `${def.id}: the camera is jammed against you ${Math.round(close / spots * 100)}% of the time`);
  }
});

test("where there is room the camera is left alone", () => {
  const open: CaveRock = { floor: () => 0, roof: () => 9 }, head = { x: 0, y: 1.55, z: 0 }, want = wanted(head, 1, 0.3);
  const eye = clearView(head, { ...want }, open);
  for (const k of ["x", "y", "z"] as const) assert.ok(Math.abs(eye[k] - want[k]) < 1e-9);
});

test("the camera glides along a sloping wall: a small turn is a small move", () => {
  const { L, rock } = rockOf(CAVES.find((c) => c.id === "cave_rimefall")!), head = { x: 0, y: L.floor(0, 6) + 1.55, z: 6 };
  let last = clearView(head, wanted(head, 0, 0.3), rock);
  for (let a = 0.01; a < Math.PI * 2; a += 0.01) {
    const eye = clearView(head, wanted(head, a, 0.3), rock);
    assert.ok(Math.hypot(eye.x - last.x, eye.y - last.y, eye.z - last.z) < 0.6, `jump at ${a.toFixed(2)}`);
    last = eye;
  }
});
