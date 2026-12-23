import { MOB_SPAWNS } from "../data/world.ts";
import { distToPolyline } from "../engine/noise.ts";
import { PATH_CAMP, PATH_MAIN } from "./layout.ts";

/**
 * Where the goblin stilt camp becomes dangerous, worked out from the camp itself. A foe there goes for a player who
 * comes within its `aggro`, and idles up to ROAM from its spawn; so outside `signed(x, z) = 0` nothing in the camp that
 * is minding its own business can notice you, and inside it something may. The scorched ground, the stakes and the
 * bone gate (warband-approach.ts) all stand on that line: what looks unsafe is unsafe.
 */
export const NOTICE: Readonly<Record<string, number>> = { goblin: 12, redcap: 13, warlord: 14 }; // MOBS[kind].aggro; the test keeps them equal
export const ROAM = 4;
const CAMP = { x: -42, z: 96, r: 18 };

export type Spot = { x: number; z: number; yaw: number };

export const WATCH = MOB_SPAWNS.filter(([, kind, x, z, zone]) => zone === "over" && kind in NOTICE && Math.hypot(x - CAMP.x, z - CAMP.z) < CAMP.r)
  .map(([, kind, x, z]) => ({ kind, x, z, r: NOTICE[kind] + ROAM }));

/** Metres inside the line (negative: outside it, on safe ground). */
export const signed = (x: number, z: number) => Math.max(...WATCH.map((w) => w.r - Math.hypot(x - w.x, z - w.z)));

/** The point of the line nearest (x, z), near enough, with the way out of the camp there. */
function onLine(x: number, z: number) {
  let nx = 0, nz = 0;
  for (let i = 0; i < 6; i++) {
    const w = WATCH.reduce((a, b) => (b.r - Math.hypot(x - b.x, z - b.z) > a.r - Math.hypot(x - a.x, z - a.z) ? b : a));
    const d = Math.hypot(x - w.x, z - w.z) || 1;
    nx = (x - w.x) / d;
    nz = (z - w.z) / d;
    x += nx * (w.r - d);
    z += nz * (w.r - d);
  }
  return { x, z, nx, nz };
}

/** A point `s` metres along the camp path, `side` metres to the left of someone walking in; it faces back down the path. */
export function along(s: number, side = 0): Spot {
  let left = s;
  for (let i = 1; i < PATH_CAMP.length; i++) {
    const [ax, az] = PATH_CAMP[i - 1], [bx, bz] = PATH_CAMP[i];
    const d = Math.hypot(bx - ax, bz - az);
    if (left <= d || i === PATH_CAMP.length - 1) {
      const dx = (bx - ax) / d, dz = (bz - az) / d;
      return { x: ax + dx * left + dz * side, z: az + dz * left - dx * side, yaw: Math.atan2(-dx, -dz) };
    }
    left -= d;
  }
  throw new Error("no path");
}

/** How far along the path the line is crossed. */
export const GATE_S = (() => {
  let s = 0;
  while (signed(along(s).x, along(s).z) < 0) s += 0.1;
  return s;
})();
export const GATE: Spot = along(GATE_S);
export const POST = 3.35; // the gate's posts, either side of the path

/** The leaning finger-post by the fork; Edda's cutting stand, the last safe ground; the Warlord's standard behind him. */
export const MARK: Spot = along(7.6, 3.3);
export const STAND: Spot = along(GATE_S - 8, 4.3);
export const STANDARD: Spot = (() => {
  const w = WATCH.find((q) => q.kind === "warlord")!;
  const d = Math.hypot(w.x - CAMP.x, w.z - CAMP.z);
  const x = w.x + ((w.x - CAMP.x) / d) * 3.6, z = w.z + ((w.z - CAMP.z) / d) * 3.6;
  return { x, z, yaw: Math.atan2(GATE.x - x, GATE.z - z) };
})();

/** The line itself, `reach` metres each way from the gate, a point every half metre. */
export function lineNear(reach: number) {
  const walk = (dir: number) => {
    const out = [onLine(GATE.x, GATE.z)];
    for (let s = 0.5; s <= reach; s += 0.5) {
      const p = out[out.length - 1];
      out.push(onLine(p.x - p.nz * dir * 0.5, p.z + p.nx * dir * 0.5));
    }
    return out;
  };
  return [...walk(-1).reverse(), ...walk(1).slice(1)];
}

/** Stakes along the line, both ways from the gate: close-set beside it, thinning out into the trees. */
export const STAKES: readonly Spot[] = [-1, 1].flatMap((dir) => {
  const out: Spot[] = [];
  let p = onLine(GATE.x, GATE.z), gone = 0, next = POST + 2.2, i = 0;
  while (gone < 26) {
    p = onLine(p.x - p.nz * dir * 0.2, p.z + p.nx * dir * 0.2);
    gone += 0.2;
    if (gone < next) continue;
    const j = Math.sin(++i * 12.9 + dir) * 0.5;
    if (distToPolyline(p.x, p.z, PATH_CAMP) > POST + 1 && distToPolyline(p.x, p.z, PATH_MAIN) > 4)
      out.push({ x: p.x + p.nx * j * 0.6, z: p.z + p.nz * j * 0.6, yaw: Math.atan2(p.nx, p.nz) + j * 0.5 });
    next += 2.5 + i * 0.35;
  }
  return out;
});

/** Old bones, all of them inside the line. */
export const BONES: readonly Spot[] = [along(GATE_S + 2.2, 2.6), along(GATE_S + 6, -3.4), along(GATE_S + 9.5, 3.6), { x: STANDARD.x + 2.4, z: STANDARD.z - 1.6, yaw: 2 }];
