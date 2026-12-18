import * as THREE from "three";
import { BOSSES } from "../../data/bosses.ts";
import { ZONES } from "../../data/zones.ts";
import { Batch } from "../../engine/kit";
import { fbm, noise2, rng, smoothstep } from "../../engine/noise";
import { buildFieldTerrain } from "../../engine/terrain";
import { BURGER, bottle, bunArch, burger, burgerSign, fries, soda } from "../burger-kit";
import { zoneNodes } from "../nodes";
import { Frame, put, type Ctx, type Glow } from "../props";
import type { ZoneBuild, ZoneEnv } from "../zone";

/**
 * Burger Land (STEVIE-01): a small open land of toasted-bun hills behind a bun arch south of
 * Hearthfen. A ketchup-and-mustard lane runs north between giant burgers, fry cartons and soda cups
 * to the Griddle, a steel ring where Stevie works the grill. Everything is code geometry in one batch.
 */
const X = ZONES.burger.ox;
const V3 = THREE.Vector3;
export const GRIDDLE = { x: BOSSES.stevie.x, z: BOSSES.stevie.z, r: BOSSES.stevie.r };
const ARCH = { x: 0, z: 1.8 };
const STALL = { x: 0, z: 93 };
/** STEVIE-03: the three lieutenants' arenas off the lane, in the order the road takes them */
export const PITS = (["gus", "sal", "pete"] as const).map((id) => ({ id, x: BOSSES[id].x, z: BOSSES[id].z, r: BOSSES[id].r }));
const laneX = (z: number) => Math.sin(z * 0.07) * 3 * smoothstep(8, 20, z) * (1 - smoothstep(46, 56, z));

/** Local ground height: bun hills, flat on the lane and the Griddle, a rim all round. Shared with the tests. */
export function burgerHeight(x: number, z: number) {
  const B = ZONES.burger.bounds;
  let h = (fbm(x * 0.035, z * 0.035, 3) - 0.5) * 3.2 + noise2(x * 0.14, z * 0.14) * 0.2;
  const lane = 1 - smoothstep(3, 7, Math.abs(x - laneX(z)));
  const ring = 1 - smoothstep(GRIDDLE.r + 2, GRIDDLE.r + 8, Math.hypot(x - GRIDDLE.x, z - GRIDDLE.z));
  const gate = 1 - smoothstep(6, 11, Math.hypot(x - ARCH.x, z - 4));
  const stall = 1 - smoothstep(6, 10, Math.hypot(x - STALL.x, z - STALL.z));
  const pit = Math.max(...PITS.map((p) => 1 - smoothstep(p.r + 1, p.r + 5, Math.hypot(x - p.x, z - p.z))));
  h *= 1 - Math.max(lane * 0.9, ring, gate, stall, pit);
  h += smoothstep(B.maxX - 8, B.maxX + 8, Math.abs(x)) * 9;
  h += smoothstep(B.maxZ - 4, B.maxZ + 10, z) * 9;
  h += smoothstep(B.minZ + 1, B.minZ - 10, z) * 9 * (1 - gate * 0.6);
  return h;
}

export function buildBurger(env: ZoneEnv): ZoneBuild {
  const { M, col } = env;
  const root = new THREE.Group();
  root.name = "burger";
  const r = rng(19019);
  const B = ZONES.burger.bounds;
  const cc = { bun: new THREE.Color(0xd9a04c), toast: new THREE.Color(0xb9772c), seed: new THREE.Color(0xf6e2b0), crust: new THREE.Color(0x9a6232), steel: new THREE.Color(0x70747a), char: new THREE.Color(0x3a3634), gus: new THREE.Color(0xb8922e), sal: new THREE.Color(0x9e3226), pete: new THREE.Color(0x46403a) };
  const tc = new THREE.Color();
  const terrain = buildFieldTerrain({
    ox: X,
    bounds: { minX: B.minX - 24, maxX: B.maxX + 24, minZ: B.minZ - 24, maxZ: B.maxZ + 24 },
    step: 2,
    sample: (x, z) => {
      const h = burgerHeight(x, z);
      const d = Math.abs(x - laneX(z));
      const path = (1 - smoothstep(2.2, 3.4, d)) * (1 - smoothstep(GRIDDLE.z - GRIDDLE.r - 2, GRIDDLE.z - GRIDDLE.r, z));
      const ring = Math.hypot(x - GRIDDLE.x, z - GRIDDLE.z);
      tc.copy(cc.bun).lerp(cc.toast, fbm(x * 0.06, z * 0.06, 2) * 0.9);
      if (noise2(x * 1.7, z * 1.7) > 0.78) tc.lerp(cc.seed, 0.7);
      // the lane: a darker toasted crust (the sauce is painted on it as geometry, below)
      if (path > 0) tc.lerp(cc.crust, path * 0.85);
      // the Griddle: brushed steel, scorched toward the middle
      if (ring < GRIDDLE.r + 1.5) tc.copy(cc.steel).lerp(cc.char, (1 - ring / (GRIDDLE.r + 1.5)) * 0.55 + noise2(x * 0.6, z * 0.6) * 0.12);
      // the lieutenants' floors: fry-pit grease, sauce-station red, smoke-pit ash
      for (const p of PITS) {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < p.r + 1) tc.lerp(cc[p.id], (1 - smoothstep(p.r - 1.5, p.r + 1, d)) * (0.55 + noise2(x * 0.5, z * 0.5) * 0.25));
      }
      tc.multiplyScalar(0.92 + noise2(x * 0.45, z * 0.45) * 0.16);
      return { h, color: tc.clone(), path };
    },
  });
  root.add(terrain.mesh);
  const groundAt = (x: number, z: number) => terrain.heightAt(x, z);
  const H = (lx: number, lz: number) => groundAt(X + lx, lz);

  const batch = new Batch();
  const glows: Glow[] = [];
  const fires: THREE.Vector3[] = [];
  const lamps: THREE.Vector3[] = [];
  const smoke: THREE.Vector3[] = [];
  const ctx: Ctx = { batch, M, col, h: groundAt, glows, smoke, fires, lamps };
  const anchors: Record<string, THREE.Vector3> = {};
  const F = (lx: number, lz: number, rot = 0, y = H(lx, lz)) => new Frame(X + lx, y, lz, rot);

  // ------------------------------------------------------------ the bun arch home, and the signs
  bunArch(ctx, F(ARCH.x, ARCH.z));
  for (const s of [
    burgerSign(ctx, F(5.2, 9, Math.PI), ["BURGER LAND", "Stevie's Griddle: north"]),
    burgerSign(ctx, F(-6.5, 48, Math.PI * 0.9), ["THE GRIDDLE", "Order at the ring. Bring friends."]),
    burgerSign(ctx, F(-5.2, 4.5, 0), ["HEARTHFEN", "back through the bun"]),
  ]) if (s) root.add(s);
  anchors.arrive = new V3(X, H(0, 5), 5);

  // ------------------------------------------------------------ the fields: giant food either side of the lane
  const clear = (x: number, z: number, pad: number) =>
    Math.abs(x - laneX(z)) > 4.5 + pad && Math.hypot(x - GRIDDLE.x, z - GRIDDLE.z) > GRIDDLE.r + 5 + pad && Math.hypot(x - ARCH.x, z - 4) > 8 + pad && Math.hypot(x - STALL.x, z - STALL.z) > 9 + pad &&
    PITS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 4 + pad);
  const placed: [number, number, number][] = [];
  const free = (x: number, z: number, rad: number) => placed.every(([px, pz, pr]) => Math.hypot(px - x, pz - z) > pr + rad + 0.6);
  for (let i = 0; i < 150 && placed.length < 46; i++) {
    const x = (r() - 0.5) * (B.maxX - B.minX - 8);
    const z = B.minZ + 5 + r() * (B.maxZ - B.minZ - 10);
    const k = r();
    const s = k < 0.3 ? 2.4 + r() * 3.2 : k < 0.55 ? 1.6 + r() * 1.6 : k < 0.8 ? 1.8 + r() * 1.4 : 1.4 + r() * 1.2;
    const rad = k < 0.3 ? s / 2 : s * 0.4;
    if (!clear(x, z, rad) || !free(x, z, rad)) continue;
    placed.push([x, z, rad]);
    const f = F(x, z, r() * 6.28, H(x, z) - 0.05);
    if (k < 0.3) burger(ctx, f, s);
    else if (k < 0.55) fries(ctx, f, s);
    else if (k < 0.8) soda(ctx, f, s);
    else bottle(ctx, f, s, r() < 0.5 ? BURGER.ketchup : BURGER.mustard);
  }
  // two landmark burgers you can see from the arch
  burger(ctx, F(-17, 30, 0.4, H(-17, 30) - 0.1), 9, 26);
  burger(ctx, F(20, 52, 1.1, H(20, 52) - 0.1), 7, 22);

  // ------------------------------------------------------------ sauce on the lane: ketchup and mustard dashes, laid flat on the crust
  for (let z = 12; z < GRIDDLE.z - GRIDDLE.r - 3; z += 3.2) {
    const x = laneX(z), dx = laneX(z + 1) - x;
    put(ctx, "flat", new THREE.BoxGeometry(0.5, 0.04, 1.9), F(x - 1.1, z, Math.atan2(dx, 1), H(x - 1.1, z) + 0.02), 0, 0, 0, 0, 0, 0, BURGER.ketchup, false);
    put(ctx, "flat", new THREE.BoxGeometry(0.5, 0.04, 1.9), F(x + 1.1, z + 1.6, Math.atan2(dx, 1), H(x + 1.1, z + 1.6) + 0.02), 0, 0, 0, 0, 0, 0, BURGER.mustard, false);
  }

  // ------------------------------------------------------------ picnic benches by the gate
  for (const [bx, bz, rot] of [[8, 14, 0.3], [-9, 15, -0.4]] as const) {
    const f = F(bx, bz, rot);
    put(ctx, "flat", new THREE.BoxGeometry(2.2, 0.1, 0.9), f, 0, 0.78, 0, 0, 0, 0, BURGER.box);
    for (const side of [-1, 1]) {
      put(ctx, "flat", new THREE.BoxGeometry(2.2, 0.08, 0.34), f, 0, 0.46, side * 0.78, 0, 0, 0, BURGER.mustard);
      put(ctx, "flat", new THREE.BoxGeometry(0.1, 0.78, 1.7), f, side * 0.9, 0.39, 0, 0, 0, 0, 0xf4f0e8);
    }
    soda(ctx, new Frame(f.at(0.5, 0.83, 0).x, f.y + 0.83, f.at(0.5, 0.83, 0).z, 0), 0.4);
    col.box(f.x, f.z, 2.3, 1.9, rot);
  }

  // ------------------------------------------------------------ the Griddle: a steel rim, fry-carton posts, heat lamps
  {
    const f = F(GRIDDLE.x, GRIDDLE.z, 0, H(GRIDDLE.x, GRIDDLE.z));
    put(ctx, "flat", new THREE.TorusGeometry(GRIDDLE.r + 1.2, 0.28, 6, 40), f, 0, 0.12, 0, Math.PI / 2, 0, 0, BURGER.steel);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      // leave the lane's mouth open at the south
      if (Math.abs(a - Math.PI * 1.5) < 0.4) continue;
      const px = GRIDDLE.x + Math.cos(a) * (GRIDDLE.r + 2.6), pz = GRIDDLE.z + Math.sin(a) * (GRIDDLE.r + 2.6);
      fries(ctx, F(px, pz, -a + Math.PI / 2), 3.2);
      if (i % 3 === 0) {
        const top = F(px, pz).at(0, 4.6, 0);
        lamps.push(top);
        glows.push({ x: top.x, y: top.y, z: top.z, size: 3.2, color: 0xffb060 });
      }
    }
  }

  // ------------------------------------------------------------ STEVIE-03: the lieutenants' pits, each open toward the lane
  for (const p of PITS) {
    const toLane = Math.atan2(laneX(p.z) - p.x, 0);
    const mouth = Math.sign(-p.x);
    // a low rim of the pit's own kind, broken where the lane comes in
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = p.x + Math.cos(a) * (p.r + 1.6), pz = p.z + Math.sin(a) * (p.r + 1.6);
      if (Math.cos(a) * mouth > 0.75) continue;
      const f = F(px, pz, -a + Math.PI / 2);
      if (p.id === "gus") fries(ctx, f, i % 2 ? 2.2 : 1.7);
      else if (p.id === "sal") bottle(ctx, f, i % 2 ? 2.4 : 1.9, i % 2 ? BURGER.ketchup : BURGER.mustard);
      else {
        put(ctx, "flat", new THREE.CylinderGeometry(0.45, 0.5, 1.2, 8), f, 0, 0.6, 0, 0, 0, 0, BURGER.char);
        col.circle(f.x, f.z, 0.5);
      }
    }
    // the centrepiece at the back of the pit, away from the lane
    const bx = p.x - mouth * (p.r - 1.5), bz = p.z;
    const f = F(bx, bz, toLane);
    if (p.id === "gus") {
      // a deep fryer: a steel tub of bubbling oil
      put(ctx, "flat", new THREE.BoxGeometry(3.2, 1.2, 2.2), f, 0, 0.6, 0, 0, 0, 0, BURGER.steel);
      put(ctx, "flat", new THREE.BoxGeometry(2.8, 0.06, 1.8), f, 0, 1.22, 0, 0, 0, 0, 0xd8a43a, false);
      const g = f.at(0, 1.4, 0);
      glows.push({ x: g.x, y: g.y, z: g.z, size: 3, color: 0xffb040 });
      smoke.push(f.at(0, 1.6, 0));
      col.box(f.x, f.z, 3.2, 2.2, toLane);
    } else if (p.id === "sal") {
      // two sauce vats, ketchup and mustard
      for (const [side, c] of [[-1, BURGER.ketchup], [1, BURGER.mustard]] as const) {
        const v = F(bx, bz + side * 1.6, 0);
        put(ctx, "flat", new THREE.CylinderGeometry(1.05, 1.1, 1.5, 14), v, 0, 0.75, 0, 0, 0, 0, BURGER.steel);
        put(ctx, "flat", new THREE.CylinderGeometry(0.95, 0.95, 0.06, 14), v, 0, 1.52, 0, 0, 0, 0, c, false);
        col.circle(v.x, v.z, 1.15);
      }
    } else {
      // a barrel smoker with its fire under it
      put(ctx, "flat", new THREE.CylinderGeometry(1.0, 1.0, 3.2, 14).rotateZ(Math.PI / 2), f, 0, 1.3, 0, 0, 0, 0, BURGER.char);
      put(ctx, "flat", new THREE.CylinderGeometry(0.18, 0.18, 2.2, 8), f, 1.2, 2.6, 0, 0, 0, 0, BURGER.char);
      for (const side of [-1, 1]) put(ctx, "flat", new THREE.BoxGeometry(0.14, 1.0, 1.6), f, side * 1.3, 0.5, 0, 0, 0, 0, BURGER.steel);
      fires.push(f.at(0, 0.35, 0));
      smoke.push(f.at(1.2, 3.8, 0));
      const g = f.at(0, 0.5, 0);
      glows.push({ x: g.x, y: g.y, z: g.z, size: 3.4, color: 0xff6a20 });
      col.box(f.x, f.z, 3.4, 2.2, toLane);
    }
    // a sign at the mouth, facing the lane
    // Gus's sign stands north of his mouth, clear of the picnic bench; the others south, clear of the Griddle sign
    const sx = p.x + mouth * (p.r + 2.4), sz = p.id === "gus" ? p.z + 3.2 : p.z - 3.2;
    const names: Record<string, [string, string]> = { gus: ["THE FRY PIT", "Gus. Hot oil. No refunds."], sal: ["SAUCE STATION", "Sal mixes it hot."], pete: ["THE SMOKE PIT", "Pete's been smoking since dawn."] };
    const sign = burgerSign(ctx, F(sx, sz, mouth > 0 ? -Math.PI / 2 : Math.PI / 2), names[p.id]);
    if (sign) root.add(sign);
  }

  // ------------------------------------------------------------ Stevie's stall and grill, north of the ring
  {
    const f = F(STALL.x, STALL.z, 0);
    put(ctx, "flat", new THREE.BoxGeometry(9, 1.1, 1.6), f, 0, 0.55, 0, 0, 0, 0, BURGER.box);
    put(ctx, "flat", new THREE.BoxGeometry(9.2, 0.12, 1.9), f, 0, 1.16, 0, 0, 0, 0, 0xf4f0e8);
    for (const side of [-1, 1]) put(ctx, "flat", new THREE.BoxGeometry(0.2, 3.6, 0.2), f, side * 4.4, 1.8, 0.7, 0, 0, 0, BURGER.steel);
    for (let i = 0; i < 9; i++) put(ctx, "flat", new THREE.BoxGeometry(1.03, 0.1, 3), f, (i - 4) * 1.03, 3.6 - 0.25, 0.2, 0.18, 0, 0, i % 2 ? BURGER.cup : BURGER.ketchup);
    col.box(f.x, f.z, 9.2, 1.9, 0);
    // the grill itself, behind the counter
    put(ctx, "flat", new THREE.BoxGeometry(4, 1.0, 1.6), f, 0, 0.5, 3.2, 0, 0, 0, BURGER.char);
    put(ctx, "flat", new THREE.BoxGeometry(4.1, 0.08, 1.7), f, 0, 1.04, 3.2, 0, 0, 0, BURGER.steel);
    for (let i = 0; i < 5; i++) put(ctx, "flat", new THREE.CylinderGeometry(0.26, 0.26, 0.09, 9), f, (i - 2) * 0.7, 1.13, 3.2 + ((i % 2) - 0.5) * 0.5, 0, 0, 0, BURGER.patty, false);
    const g = f.at(0, 1.2, 3.2);
    fires.push(f.at(0, 0.5, 3.2));
    smoke.push(f.at(0, 1.6, 3.2));
    glows.push({ x: g.x, y: g.y, z: g.z, size: 5, color: 0xff7a30 });
    const q = f.at(0, 0, 3.2);
    col.box(q.x, q.z, 4.1, 1.7, 0);
    burger(ctx, F(STALL.x - 7.5, STALL.z + 1, 0.2), 3.4);
    bottle(ctx, F(STALL.x + 6.6, STALL.z + 0.6, 0), 2.6, BURGER.ketchup);
    bottle(ctx, F(STALL.x + 8.2, STALL.z + 1.4, 0), 2.4, BURGER.mustard);
    const s = burgerSign(ctx, new Frame(f.x, f.y + 3.2, f.z + 0.9, Math.PI), ["STEVIE'S"], 4.2);
    if (s) root.add(s);
  }

  batch.build(root);
  const nodes = zoneNodes(M, root, col, "burger", groundAt);

  const regions: Record<string, [string, string]> = {
    bun_gate: ["The Bun Gate", "Hearthfen is back through the bun"],
    griddle: ["The Griddle", "Stevie's ring. The steel is hot."],
    pit_gus: ["The Fry Pit", "Gus, the Head Fry Cook, keeps the oil hot"],
    pit_sal: ["The Sauce Station", "Saucy Sal's vats. Mind your boots."],
    pit_pete: ["The Smoke Pit", "Pete the Pitmaster. The smoke never stops."],
    stall: ["Stevie's", "Best burgers this side of the bun"],
    burger: ["Burger Land", "Sesame hills. Something is on the grill."],
  };
  const regionAt = (x: number, z: number) => {
    const lx = x - X;
    if (Math.hypot(lx - GRIDDLE.x, z - GRIDDLE.z) < GRIDDLE.r + 3) return "griddle";
    for (const p of PITS) if (Math.hypot(lx - p.x, z - p.z) < p.r + 2) return "pit_" + p.id;
    if (z > STALL.z - 4) return "stall";
    if (z < 14) return "bun_gate";
    return "burger";
  };
  const surfaceAt = (x: number, z: number): "wood" | "stone" | "dirt" | "grass" =>
    Math.hypot(x - X - GRIDDLE.x, z - GRIDDLE.z) < GRIDDLE.r + 1.5 ? "stone" : "dirt";

  return {
    root,
    groundAt,
    surfaceAt,
    regionAt,
    regions,
    fires,
    lamps,
    glows,
    smoke,
    nodes,
    anchors,
    fog: { color: 0xf0c890, density: 0.006 },
    sky: { zen: 0x5aa0e0, hor: 0xffd9a0, sun: 0xffe2b0, dim: 1, mix: 0.6 },
  };
}
