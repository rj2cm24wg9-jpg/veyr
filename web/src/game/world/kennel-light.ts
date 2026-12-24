import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, Sphere, Vector3, type Object3D } from "three";
import { rng } from "../engine/noise.ts";
import { tag } from "../engine/tag.ts";
import { unpackMarket } from "./hearthfen-market.ts";
import { BARRED_SLIT_MESH, DEN_ROOF_MESH } from "./kennel-light-meshes.ts";
import { LightPaint } from "./light-shafts.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

/**
 * Light in the Royal Kennels. The roof of Boe's den has fallen in, and cold sky comes down through it on to the middle of
 * the floor, so that a black hound stands against it; the lanterns on the rock wash the wall round them. In the yard two
 * high barred slits do the same on a smaller scale. Only what is seen: nothing here blocks, hurts, or is saved or sent.
 */
/** the hole over the middle of the den's floor; the dome's surface is at `y` there */
export const DEN_HOLE = { r: 3.1, y: 17.75 } as const;
/** zone-local, on the inner face of the yard's west wall; the light lands at (tx, tz) */
export const YARD_SLITS = [{ x: -11.58, y: 5.3, z: 80.6, tx: -3.4, tz: 82.6 }, { x: -11.58, y: 5.3, z: 94.2, tx: -3.8, tz: 91.6 }] as const;

/** Cuts the hole: drops the dome's triangles that lie inside it. */
export function openDome(dome: BufferGeometry) {
  const p = dome.getAttribute("position"), idx = dome.index!, keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
    if (t.some((v) => Math.hypot(p.getX(v), p.getZ(v)) > DEN_HOLE.r)) keep.push(...t);
  }
  dome.setIndex(keep);
}

const warm = new Color();
/** What the lanterns add to the colour of the rock at (x, y, z), painted in once: Low has only two real lamps to spend. */
export function lanternLight(x: number, y: number, z: number, radius: number, angles: readonly number[]) {
  let k = 0;
  for (const a of angles) k += Math.exp(-((x - Math.cos(a) * radius) ** 2 + ((y - 3.9) * 0.8) ** 2 + (z - Math.sin(a) * radius) ** 2) / 8);
  return warm.setRGB(1.5, 0.72, 0.3).multiplyScalar(k);
}

type Panel = { at: Vector3; u: Vector3; v: Vector3; color: number };
/** Flat pieces of plain sky, in one draw. */
function skyMesh(panels: Panel[]) {
  const pos: number[] = [], rgb: number[] = [], c = new Color();
  for (const { at, u, v, color } of panels) {
    c.setHex(color);
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(at.x + u.x * s + v.x * t, at.y + u.y * s + v.y * t, at.z + u.z * s + v.z * t);
      rgb.push(c.r, c.g, c.b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  return tag(new Mesh(g, new MeshBasicMaterial({ vertexColors: true })), "sky");
}

/** `F` makes a frame at zone-local (x, z); `den` is the middle of the den, `lanterns` the lights on its wall, `own` any sky the zone shows elsewhere. */
export function buildKennelLight(put: typeof Put, ctx: Ctx, F: (x: number, z: number, rot?: number, y?: number) => Frame, root: Object3D, den: { x: number; z: number }, lanterns: readonly Vector3[], own: Panel[]) {
  const r = rng(812), paint = new LightPaint(r), hub = F(den.x, den.z);
  const up = (x: number, y: number, z: number) => hub.at(x, y, z);

  // the den: one broad fall of light with two thinner ones breaking away from it
  put(ctx, "flat", unpackMarket(DEN_ROOF_MESH), F(den.x, den.z, 0, DEN_HOLE.y), 0, 0, 0, 0, 0, 0, 0xffffff, false);
  for (const [x0, z0, x1, z1, narrow, wide, power] of [[-0.4, 0.5, 0.3, 0.2, 1.7, 3.5, 1.5], [0.9, -0.6, 2.6, -1.6, 0.7, 1.5, 0.9], [-1.2, 0.2, -2.7, 1.5, 0.6, 1.3, 0.8]] as const) {
    paint.shaft(up(x0, DEN_HOLE.y - 0.4, z0), up(x1, -1.5, z1), narrow, wide, power, 1);
  }
  paint.pool(up(0.2, 0.05, 0.1), 4.6, 1.5, 0.4, 0, 0, 1);
  paint.pool(up(-0.3, 0.05, 0.4), 2.3, 0.9, 1.9, 0, 0, 1);
  for (let k = 0; k < 26; k++) {
    const q = r() * Math.PI * 2, out = Math.sqrt(r()) * 2.6;
    paint.mote(up(Math.cos(q) * out, 0.6 + r() * 7, Math.sin(q) * out), 0.022 + r() * 0.022, 0.9, 1);
  }
  // each lantern's light on the rock behind it, and on the dirt below
  for (const p of lanterns) {
    const dx = hub.x - p.x, dz = hub.z - p.z, far = Math.hypot(dx, dz), ix = dx / far, iz = dz / far;
    paint.halo(new Vector3(p.x + ix * 0.5, p.y - 0.2, p.z + iz * 0.5), 3.4, 0.34);
    paint.pool(new Vector3(p.x + ix * 1.7, 0.05, p.z + iz * 1.7), 2.6, 0.95, Math.atan2(iz, ix) + Math.PI / 2);
  }

  // the yard
  const panels: Panel[] = [...own, { at: up(0, DEN_HOLE.y + 1.6, 0), u: new Vector3(5.2, 0, 0), v: new Vector3(0, 0, 5.2), color: 0x8a98b4 }];
  for (const s of YARD_SLITS) {
    const f = F(s.x, s.z, Math.PI / 2, s.y), to = F(s.tx, s.tz), at = f.at(0, 0.8, 0.02);
    put(ctx, "flat", unpackMarket(BARRED_SLIT_MESH), f, 0, 0, 0, 0, 0, 0, 0xffffff, false);
    panels.push({ at, u: f.at(0.56, 0.8, 0.02).sub(at), v: new Vector3(0, 0.8, 0), color: 0x8a98b4 });
    paint.shaft(f.at(0, 0.8, 0.1), new Vector3(to.x, -0.6, to.z), 0.5, 1.35, 1.15, 1);
    paint.pool(new Vector3(to.x - 0.5, 0.09, to.z), 1.9, 1.3, 0, 0, 0, 1);
    for (let k = 0; k < 5; k++) paint.mote(f.at(0, 0.8, 0.1).lerp(new Vector3(to.x, 0, to.z), 0.3 + r() * 0.6), 0.02 + r() * 0.02, 0.9, 1);
  }

  const mesh = paint.mesh("kennel-light");
  paint.fill(mesh.geometry);
  mesh.geometry.boundingSphere = new Sphere(F(0, 100).at(0, 6, 0), 38); // the yard and the den
  paint.uniforms.uI.value = 1.1; // as the game holds its lamps in here, whatever the hour
  root.add(mesh, skyMesh(panels));
  return {
    mesh,
    update(t: number) {
      paint.uniforms.uTime.value = t;
    },
  };
}
