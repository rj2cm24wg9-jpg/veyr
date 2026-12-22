import * as THREE from "three";
import { boxUV, merge, prep } from "../engine/kit";
import { lowTier } from "../engine/lowTier";
import { rng } from "../engine/noise";
import type { Mats } from "../engine/materials";
import { Frame, put, sack, type Ctx } from "./props";

const TIMBER = 0x4a3f34;
const SPAR = 0x5b4632;
/** sailcloth, patched over the years: every panel is one of these */
const CLOTH = [0xd8c8a4, 0xcdbba6, 0xc2ab88, 0xb89a78];

const HEIGHT = 11;
const FOOT = 3.4;
const HEAD = 2.4;
const SEG = () => (lowTier() ? 12 : 16);
/** the tower's radius `y` metres up */
const radiusAt = (y: number) => FOOT + ((HEAD - FOOT) * y) / HEIGHT;
const LEAN = Math.atan((FOOT - HEAD) / HEIGHT);

export const MILL = { x: 168, z: -34, rot: 0.6 };

/** the trodden yard no crop is sown in: a ring at the wall, wider before the door, and a path out from it */
export function inMillYard(dx: number, dz: number, rot: number) {
  const out = dx * Math.sin(rot) + dz * Math.cos(rot);
  const across = dx * Math.cos(rot) - dz * Math.sin(rot);
  const d = Math.hypot(dx, dz);
  return d < 4.4 || (d < 6.4 && out > Math.abs(across)) || (out > 0 && out < 12 && Math.abs(across) < 1.3);
}

/** a box keeping only some faces (0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z): the overworld batch is always drawn whole, so faces nobody can see still cost */
function faces(geo: THREE.BufferGeometry, keep: number[]) {
  const idx = Array.from(geo.getIndex()!.array);
  geo.setIndex(keep.flatMap((f) => idx.slice(f * 6, f * 6 + 6)));
  geo.clearGroups();
  return geo;
}

/** a course of the tower from y0 to y1, standing `proud` of the wall line, with the masonry kept at one scale */
function course(y0: number, y1: number, proud = 0) {
  const g = new THREE.CylinderGeometry(radiusAt(y1) + proud, radiusAt(y0) + proud, y1 - y0, SEG(), 1, true);
  const uv = g.getAttribute("uv");
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) uv.setXY(i, uv.getX(i) * 9, (pos.getY(i) + (y0 + y1) / 2) / 2);
  return g;
}

/** Four lattice arms and their patched cloths as one mesh, so the whole wheel is a single draw. */
export function sailGeometry() {
  const r = rng(16834);
  const parts: THREE.BufferGeometry[] = [];
  const low = lowTier();
  const ENDS = [0, 1, 2, 3, 4, 5];
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number, a: number, color: number, twist = 0, keep = ENDS) => {
    const g = faces(new THREE.BoxGeometry(w, h, d), low ? keep : ENDS);
    g.translate(x, y, z);
    g.rotateY(twist).rotateZ(a);
    parts.push(prep(g, color));
  };
  const BARS = 8;
  const FROM = 1.75;
  const STEP = 0.74;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    bar(0.26, 7.5, 0.2, 0, 3.75, 0, a, SPAR, 0, [0, 1, 4, 5]);
    // the lattice is pitched to the wind, the cloth laced over the front of it
    const TWIST = 0.16;
    for (let k = 0; k <= BARS; k += low ? 2 : 1) bar(2.0, 0.08, 0.08, 0.72, FROM + k * STEP, 0, a, SPAR, TWIST, [4, 5]);
    for (const x of [-0.24, 0.72, 1.68]) bar(0.08, BARS * STEP + 0.1, 0.08, x, FROM + (BARS * STEP) / 2, 0, a, SPAR, TWIST, [0, 1, 4, 5]);
    for (let k = 0; k < BARS / 2; k++) {
      // one arm has lost its outermost cloth, and another is reefed short: the lattice shows through
      if (i === 1 && k === 3) continue;
      const reef = i === 2 && k === 0 ? 0.5 : 1;
      const h = STEP * 2 * reef - 0.05;
      bar(1.8, h, 0.03, 0.76, FROM + (k * 2 + 2) * STEP - h / 2, 0.06, a, CLOTH[Math.floor(r() * CLOTH.length)], TWIST, [4, 5]);
    }
  }
  const hub = new THREE.CylinderGeometry(0.42, 0.42, 0.6, 8);
  hub.rotateX(Math.PI / 2);
  parts.push(prep(hub, TIMBER));
  const nose = new THREE.ConeGeometry(0.3, 0.4, 8);
  nose.rotateX(Math.PI / 2).translate(0, 0, 0.5);
  parts.push(prep(nose, 0x55595e));
  return merge(parts);
}

/**
 * The tower mill east of Hearthfen: stone below, limewashed above, a thatched cap and a turning wheel of sails.
 * Everything but the wheel goes into the shared batches. Returns the wheel, which turns about its own z.
 */
export function towerMill(ctx: Ctx, M: Mats, x: number, z: number, rot: number) {
  const y = ctx.h(x, z);
  const f = new Frame(x, y, z, rot);
  /** a frame turned `a` round the tower, so a thing set at (0, h, radius) stands against its wall */
  const round = (a: number) => new Frame(x, y, z, rot + a);
  const low = lowTier();
  /** a box set against the wall: its back is never seen, and on Low nor are its ends */
  const onWall = (g: THREE.BufferGeometry) => faces(g, low ? [0, 1, 4] : [0, 1, 2, 3, 4]);

  put(ctx, "stone", course(-1.2, 0.5, 0.28), f, 0, -0.35, 0, 0, 0, 0, 0xb4aca0);
  put(ctx, "stone", course(0.4, 4.6), f, 0, 2.5, 0, 0, 0, 0, 0xe4dccf);
  put(ctx, "plaster", course(4.6, HEIGHT, -0.04), f, 0, (4.6 + HEIGHT) / 2, 0, 0, 0, 0, 0xf2e6d0);
  for (const [at, h, proud] of [[4.6, 0.26, 0.12], [8.0, 0.18, 0.06], [10.85, 0.3, 0.16]]) put(ctx, "flat", course(at - h / 2, at + h / 2, proud), f, 0, at, 0, 0, 0, 0, TIMBER);
  // timber posts run the limewashed storeys from ring to ring
  for (let i = 0; i < 8; i++) put(ctx, "flat", faces(new THREE.BoxGeometry(0.2, HEIGHT - 4.6, 0.16), [0, 1, 4]), round(((i + 0.5) / 8) * Math.PI * 2), 0, (4.6 + HEIGHT) / 2, radiusAt((4.6 + HEIGHT) / 2), -LEAN, 0, 0, TIMBER);

  // the cap: a deep skirt of thatch, a steeper crown, and an iron finial
  put(ctx, "thatch", new THREE.CylinderGeometry(1.9, 3.1, 1.5, SEG(), 1), f, 0, 11.65, 0, 0, 0, 0, 0xd8c8a0);
  put(ctx, "thatch", new THREE.ConeGeometry(2.0, 2.6, SEG(), 1, true), f, 0, 13.6, 0, 0, 0, 0, 0xc8b48c);
  put(ctx, "metal", new THREE.ConeGeometry(0.09, 1.1, low ? 4 : 6, 1, true), f, 0, 15.3, 0, 0, 0, 0, 0x55595e, false);

  // the windshaft and the beam it rests on carry the wheel clear of the wall
  put(ctx, "flat", new THREE.CylinderGeometry(0.24, 0.24, 1.7, low ? 6 : 8, 1, true), f, 0, 10.5, 2.55, Math.PI / 2, 0, 0, TIMBER);
  put(ctx, "flat", onWall(new THREE.BoxGeometry(1.5, 0.34, 0.5)), f, 0, 10.1, 2.6, 0, 0, 0, TIMBER);

  // the door, under a little hood, with a worn step
  const dz = radiusAt(1.4);
  put(ctx, "planksDark", onWall(boxUV(1.25, 2.1, 0.16, 1, 2)), f, 0, 1.5, dz + 0.02, -LEAN);
  for (const s of [-1, 1]) put(ctx, "flat", onWall(new THREE.BoxGeometry(0.2, 2.3, 0.32)), f, s * 0.72, 1.55, dz, -LEAN, 0, 0, TIMBER);
  put(ctx, "flat", onWall(new THREE.BoxGeometry(1.8, 0.24, 0.4)), f, 0, 2.7, dz - 0.06, -LEAN, 0, 0, TIMBER);
  put(ctx, "stone", faces(boxUV(1.9, 0.5, 1.0, 1, 1), low ? [2, 4] : [0, 1, 2, 4]), f, 0, 0.2, dz + 0.6, 0, 0, 0, 0xc8c0b4);

  // a lantern hung beside the door: the only light on the yard after dark. It sits below and ahead of the sails' sweep
  put(ctx, "flat", faces(new THREE.BoxGeometry(0.09, 0.09, 0.8), low ? [0, 1, 2] : [0, 1, 2, 3, 4]), f, 1.2, 2.72, dz + 0.2, 0, 0, 0, TIMBER);
  put(ctx, "metal", new THREE.ConeGeometry(0.22, 0.18, 4, 1, low), f, 1.2, 2.5, dz + 0.5, 0, Math.PI / 4, 0, 0x55595e, false);
  put(ctx, "window", faces(new THREE.BoxGeometry(0.2, 0.28, 0.2), [0, 1, 4, 5]), f, 1.2, 2.28, dz + 0.5, 0, 0, 0, 0xffffff, false);
  const lit = f.at(1.2, 2.28, dz + 0.5);
  ctx.glows.push({ x: lit.x, y: lit.y, z: lit.z, size: 4, color: 0xffb060 });
  ctx.lamps.push(lit);

  // small lit windows, round the tower so one shows from every side
  for (const [a, wy] of [[0.62, 6.3], [-0.7, 3.2], [2.2, 6.3], [-2.1, 6.3], [Math.PI, 3.2]]) {
    const wf = round(a);
    const wz = radiusAt(wy);
    put(ctx, "window", faces(new THREE.BoxGeometry(0.62, 0.8, 0.1), [4]), wf, 0, wy, wz + 0.02, -LEAN, 0, 0, 0xffffff, false);
    if (low) put(ctx, "flat", faces(new THREE.BoxGeometry(0.86, 1.04, 0.06), [4]), wf, 0, wy, wz - 0.01, -LEAN, 0, 0, TIMBER);
    else {
      for (const s of [-1, 1]) put(ctx, "flat", onWall(new THREE.BoxGeometry(0.12, 1.0, 0.24)), wf, s * 0.37, wy, wz, -LEAN, 0, 0, TIMBER);
      for (const s of [-1, 1]) put(ctx, "flat", onWall(new THREE.BoxGeometry(0.94, 0.14, 0.28)), wf, 0, wy + s * 0.46, wz - s * 0.04, -LEAN, 0, 0, TIMBER);
      put(ctx, "flat", onWall(new THREE.BoxGeometry(0.05, 0.8, 0.14)), wf, 0, wy, wz + 0.02, -LEAN, 0, 0, TIMBER);
    }
    const p = wf.at(0, wy, wz + 0.2);
    ctx.glows.push({ x: p.x, y: p.y, z: p.z, size: 3.2, color: 0xffa040 });
  }

  // a spent millstone leans by the door, with the day's sacks on the other side; Low goes without
  if (!low) {
    const sf = round(0.62);
    const stone = new THREE.TorusGeometry(0.42, 0.26, 6, 16);
    stone.scale(1, 1, 0.45);
    put(ctx, "stone", stone, sf, 0, 0.6, radiusAt(0.6) + 0.5, -0.32, 0, 0, 0xb8b0a4);
    for (const [a, out] of [[-0.42, 0.75], [-0.6, 0.6], [-0.52, 1.25]]) {
      const p = round(a).at(0, 0, FOOT + out);
      sack(ctx, p.x, p.z);
    }
  }
  ctx.col.circle(x, z, FOOT);

  const wheel = new THREE.Mesh(sailGeometry(), M.flat);
  wheel.name = "mill-sails";
  wheel.castShadow = true;
  wheel.receiveShadow = true;
  const sails = new THREE.Group();
  sails.add(wheel);
  sails.position.copy(f.at(0, 10.5, 3.45));
  sails.rotation.y = rot;
  return sails;
}
