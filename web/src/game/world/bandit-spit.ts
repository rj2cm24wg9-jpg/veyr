import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry, Mesh, Vector3, type Material, type Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tint } from "../engine/kit.ts";
import { rng } from "../engine/noise.ts";
import type { Seat } from "./fire-warmth.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const HIGH = 0.98; // the pole, above the ground
const TURNS = 1.15; // radians a second: a hand's pace
const CRANK = { at: -1.42, arm: 0.13 }; // along the pole from its middle, and how far the handle stands off it

/** Only what a merge needs, as plain numbers, so that a loaded model joins shapes made here. */
function plain(g: BufferGeometry) {
  const src = g.index ? g.toNonIndexed() : g, out = new BufferGeometry(), n = src.getAttribute("position").count;
  for (const name of ["position", "normal", "color"]) {
    const a = src.getAttribute(name), v = new Float32Array(n * 3).fill(1);
    if (a) for (let i = 0; i < n; i++) { v[i * 3] = a.getX(i); v[i * 3 + 1] = a.getY(i); v[i * 3 + 2] = a.getZ(i); }
    out.setAttribute(name, new BufferAttribute(v, 3));
  }
  return out;
}

/** What turns, about its own z: the pole, its crank, and the joint on it once that is loaded. One mesh. */
function turning(roast: BufferGeometry | null) {
  const wood = 0x4c3c2e, parts = [
    tint(new CylinderGeometry(0.036, 0.04, 2.88, 6).rotateX(Math.PI / 2), wood),
    tint(new BoxGeometry(0.05, CRANK.arm + 0.05, 0.05).translate(0, CRANK.arm / 2, CRANK.at), wood),
    tint(new CylinderGeometry(0.028, 0.028, 0.2, 6).rotateX(Math.PI / 2).translate(0, CRANK.arm, CRANK.at - 0.1), 0x6b543c),
  ].map(plain);
  if (roast) {
    // the hunters' joint (over_prop_roast_a, our own), big enough for a camp, run through along its length
    const joint = plain(roast);
    joint.computeBoundingBox();
    const mid = joint.boundingBox!.getCenter(new Vector3());
    parts.push(joint.translate(-mid.x, -mid.y, -mid.z).scale(1.6, 1.6, 1.6).rotateY(Math.PI / 2).translate(0, 0, 0.06));
  }
  return mergeGeometries(parts)!;
}

const COALS = 28;
/** Coals raked out under the joint: ash worn away into the earth, a glow at the heart, and burnt lumps heaped over it so that it shows between them. */
function coalBed(put: typeof Put, ctx: Ctx, f: Frame, r: () => number) {
  const ash = new CylinderGeometry(0.34, 0.56, 0.07, 18, 1, true), p = ash.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), worn = 1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5);
    p.setXYZ(i, x * worn * 0.85, p.getY(i), z * worn * 1.2);
  }
  ash.computeVertexNormals();
  const earth = new Color(0x5f5232), soot = new Color(0x2a2620);
  tint(ash, (_x, y) => (y > 0 ? soot : earth));
  put(ctx, "flat", ash, f, 0, 0.03, 0.15, 0, 0, 0, 0xffffff, false);
  put(ctx, "ember", new CircleGeometry(0.36, 14).rotateX(-Math.PI / 2).scale(0.8, 1, 1.2), f, 0, 0.066, 0.15, 0, 0, 0, 0xffffff, false);
  // laid round and round from the middle, evenly, and no two alike
  for (let k = 0; k < COALS; k++) {
    const q = k * 2.39996 + r() * 0.4, far = Math.sqrt((k + 0.5) / COALS), s = 0.085 + r() * 0.035;
    // the stub of a branch, burnt through: longer than thick, lying more or less flat
    const lump = new BoxGeometry(s * 1.55, s * 0.8, s, 1, 1, 1).rotateX(r() * 1.6).rotateZ((r() - 0.5) * 0.8);
    put(ctx, "flat", lump, f, Math.cos(q) * far * 0.31, 0.115 - far * far * 0.035, 0.15 + Math.sin(q) * far * 0.46, 0, r() * 6, 0, r() < 0.25 ? 0x57504a : 0x241f1c, false);
  }
}

/**
 * A spit over raked coals beside the bandits' fire, and the log its turner sits on. The forks, coals and log join the
 * camp's own meshes; what turns is one small mesh more, paid for by the weapon he puts down to turn it (fire-warmth.ts).
 * `home` is where its turner belongs. `f` looks along the pole towards the fire: the turner sits at the near end.
 */
export function buildBanditSpit(put: typeof Put, ctx: Ctx, f: Frame, material: Material, home: Vector3, roast: () => Promise<Object3D>) {
  const r = rng(431);
  for (const z of [-0.98, 0.98]) {
    put(ctx, "bark", new CylinderGeometry(0.05, 0.065, 1.12, 6), f, 0, 0.46, z, 0, 0, 0, 0x5a4a3a);
    for (const s of [-1, 1]) put(ctx, "bark", new CylinderGeometry(0.03, 0.045, 0.28, 5), f, s * 0.08, 1.08, z, 0, 0, -s * 0.55, 0x5a4a3a);
  }
  coalBed(put, ctx, f, r);
  put(ctx, "bark", new CylinderGeometry(0.17, 0.19, 1.05, 12).rotateZ(Math.PI / 2), f, 0, 0.17, -1.88, 0, 0.12, 0, 0x7a6450);
  // its sawn ends, pale
  for (const s of [-1, 1]) put(ctx, "bark", new CircleGeometry(0.155, 12).rotateY((s * Math.PI) / 2).translate(s * 0.53, 0, 0), f, 0, 0.17, -1.88, 0, 0.12, 0, 0xb09468, false);
  const coals = f.at(0, 0.25, 0.15);
  ctx.glows.push({ x: coals.x, y: coals.y, z: coals.z, size: 2.6, color: 0xc04a18 });
  // and a haze past the turner as you come by the west road, for his shape to show against
  const past = f.at(3, 1.3, -1.2);
  ctx.glows.push({ x: past.x, y: past.y, z: past.z, size: 8.5, color: 0xb8541e });

  const axle = new Group(), mesh = new Mesh(turning(null), material);
  axle.name = "bandit-spit";
  axle.add(mesh);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  axle.position.copy(f.at(0, HIGH, 0));
  const ahead = f.at(0, 0, 1).sub(f.at(0, 0, 0)), foot = f.at(0, 0, -1.86), handle = new Vector3();
  axle.rotation.y = Math.atan2(ahead.x, ahead.z);
  let asked = false;
  const seat: Seat = { at: foot, yaw: axle.rotation.y, hand: handle, home };
  return {
    seat,
    axle,
    turn(root: Object3D, t: number) {
      if (axle.parent !== root) root.add(axle);
      mesh.rotation.z = (t * TURNS) % (Math.PI * 2);
      // the handle, for the hand on it
      const a = mesh.rotation.z;
      handle.copy(f.at(-Math.sin(a) * CRANK.arm, HIGH + Math.cos(a) * CRANK.arm, CRANK.at - 0.1));
      if (asked) return;
      asked = true;
      roast().then((model) => {
        let joint: BufferGeometry | null = null;
        model.updateMatrixWorld(true);
        model.traverse((o) => { if ((o as Mesh).isMesh) joint ??= (o as Mesh).geometry.clone().applyMatrix4(o.matrixWorld); });
        if (!joint) return;
        mesh.geometry.dispose();
        mesh.geometry = turning(joint);
      }).catch((e) => console.warn("[camp] the spit stays bare:", e));
    },
  };
}
