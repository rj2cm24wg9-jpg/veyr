import { IcosahedronGeometry, Vector3, type BufferAttribute, type BufferGeometry, type Object3D, type Points, type ShaderMaterial } from "three";
import { rng } from "../engine/noise.ts";
import { unpackMarket } from "./hearthfen-market.ts";
import { LightPaint } from "./light-shafts.ts";
import { TOLL_BELL_MESH } from "./toll-bell-meshes.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

/**
 * The toll-bell on the Kingsroad, at the mouth of the bricked-up customs yard (campaign chapter 4). Coals burn under the
 * bell in an open chamber, and their light falls out between its posts: across the road, and back towards the yard.
 *
 * It is only a place and its light. Nothing here can be pressed, nothing is saved or sent, and it does not ring.
 *
 * Draws: none added. The bell-house joins the zone's own flat-coloured mesh and the coals its ember mesh, and the light
 * shares one instanced mesh with the zone's lamp halos, which it takes over from the game's own halo points (as
 * hearthfen-lanterns.ts does in the village).
 */
const HEART = 2.98;

/** Where it stands in the Kingdom, and which way its pay window faces. */
export const TOLL_SPOT = { x: -102.5, z: 5.7, rot: Math.PI + 0.45 } as const;

/** Where each shaft lands, in the bell-house's own directions (+z the road, +x the yard), and how wide it has grown. */
export const SHAFTS: readonly (readonly [x: number, z: number, wide: number, power: number])[] = [
  [-2.7, 5.2, 1.7, 0.7], [0.4, 6.4, 2.3, 1], [3.2, 4.8, 1.6, 0.8],
  [5.2, 1.8, 1.9, 0.6], [5.0, -1.9, 1.6, 0.45],
  [-5.0, 0.7, 1.8, 0.55], [0.6, -4.8, 1.7, 0.5],
];

/** The zone's own lamp halos (engine/particles.ts buildGlows). */
type Halos = Points<BufferGeometry, ShaderMaterial>;
const isHalos = (o: Object3D): o is Halos => (o as Halos).isPoints && !!(o as Halos).geometry.getAttribute("gsize");

export function buildTollLight(put: typeof Put, ctx: Ctx, f: Frame, root: Object3D) {
  put(ctx, "flat", unpackMarket(TOLL_BELL_MESH), f, 0, 0, 0);
  const r = rng(417);
  for (let k = 0; k < 14; k++) {
    const q = r() * Math.PI * 2, out = Math.sqrt(r()) * 0.36, s = 0.06 + r() * 0.05;
    put(ctx, "ember", new IcosahedronGeometry(s, 0), f, Math.cos(q) * out, 2.72 + r() * 0.07, Math.sin(q) * out, 0, q, 0, 0xffffff, false);
  }
  ctx.col.circle(f.x, f.z, 1.45);
  // the light it throws on the ground and on people is one of the game's own lamps, at night
  ctx.lamps.push(f.at(0, HEART, 1.6));

  const paint = new LightPaint(r);
  for (const [x, z, wide, power] of SHAFTS) {
    const far = Math.hypot(x, z), from = f.at((x / far) * 0.5, HEART + 0.2, (z / far) * 0.5), to = f.at(x, 0, z);
    to.y = ctx.h(to.x, to.z) - 0.1;
    paint.shaft(from, to, 0.3, wide, power);
    const slope = (dx: number, dz: number) => (ctx.h(to.x + dx, to.z + dz) - ctx.h(to.x - dx, to.z - dz)) / (2 * (dx + dz));
    const lit = to.clone().lerp(from, 0.16);
    lit.y = ctx.h(lit.x, lit.z) + 0.07;
    paint.pool(lit, wide * 1.25, power, Math.atan2(to.z - from.z, to.x - from.x), slope(1, 0), slope(0, 1));
    for (let k = 0; k < 3; k++) paint.mote(from.clone().lerp(to, 0.25 + r() * 0.5), 0.028 + r() * 0.02, power);
  }
  // one glow stands behind the bell, so that bell and posts are dark against it; a fainter one spills in front
  paint.halo(f.at(0, HEART + 0.25, 0), 1.5, 1, 0.7);
  paint.halo(f.at(0, HEART, 0), 2.6, 0.16, -1);

  const mesh = paint.mesh("toll-light"), { uniforms } = paint;
  mesh.frustumCulled = false; // the lamps are all over the zone, and their points were never culled either
  mesh.visible = false;       // until it has the lamps, so there is never a second draw
  root.add(mesh);

  return {
    mesh,
    /** Cheap to call every frame. The game adds the halos after the zone is built, so they are taken over here. */
    update(t: number) {
      uniforms.uTime.value = t;
      if (mesh.visible) return;
      const halos = root.children.find(isHalos);
      if (!halos) return;
      const { position, gcolor, gsize } = halos.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        paint.lamp(new Vector3().fromBufferAttribute(position as BufferAttribute, i), gsize.getX(i), new Vector3().fromBufferAttribute(gcolor as BufferAttribute, i));
      }
      paint.fill(mesh.geometry);
      for (const k of ["uI", "uScale"]) uniforms[k] = halos.material.uniforms[k];
      halos.visible = false;
      mesh.visible = true;
    },
  };
}
