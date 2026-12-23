import {
  AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Vector3,
  type Camera,
} from "three";
import { tag } from "../engine/tag.ts";
import type { LandmarkKitContext } from "./landmark-kit.ts";
import { unpack } from "./stations.ts";
import { WAYLIGHT_FLAME, WAYLIGHT_MESH } from "./waylight-meshes.ts";
import { WAYLIGHTS } from "./waylight-places.ts";

export const WAKE_RANGE = 3.4;
const REACH = 5; // how far in front of a third-person camera its player walks
const EMBER = 0.1, FLARE = 1.3, STEP = 0.28;
const AMBER = new Color(0xffa040), COAL = new Color(0xc04a1c);

/** The waylight a player seen through this camera has come up to: the nearest within range of the line from eye to player. */
export function nearWaylight(x: number, z: number, dx: number, dz: number): number {
  const len = Math.hypot(dx, dz) || 1;
  let best = -1, near = WAKE_RANGE;
  WAYLIGHTS.forEach((w, i) => {
    const along = Math.max(0, Math.min(REACH, ((w.x - x) * dx + (w.z - z) * dz) / len));
    const d = Math.hypot(w.x - x - (dx / len) * along, w.z - z - (dz / len) * along);
    if (d < near) { near = d; best = i; }
  });
  return best;
}

export const readWaylights = (raw: string | null): Set<string> => {
  try {
    const ids: unknown = JSON.parse(raw ?? "[]");
    return new Set(Array.isArray(ids) ? WAYLIGHTS.map((w) => w.id).filter((id) => ids.includes(id)) : []);
  } catch { return new Set(); }
};

const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};
const saveKey = () => `veyrmarch.waylights.${store.get("veyrmarch.char") ?? "local"}`;

/** A soft disc: bright only at the heart, falling away in rings to nothing at the rim. */
function halo() {
  const position: number[] = [], color: number[] = [], index: number[] = [], sides = 12;
  const rings = [[0, 1], [0.2, 0.55], [0.5, 0.14], [1, 0]];
  for (const [r, c] of rings) for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    position.push(Math.cos(a) * r, Math.sin(a) * r, 0);
    color.push(c, c, c);
  }
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < sides; i++) {
    const a = k * sides + i, b = k * sides + (i + 1) % sides;
    if (k) index.push(a, a + sides, b);
    index.push(b, a + sides, b + sides);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(position, 3));
  geo.setAttribute("color", new Float32BufferAttribute(color, 3));
  return geo.setIndex(index);
}

/** Two draws, and none out of view: the posts, and their light (a halo on each lantern and a pool on the ground). */
export function buildWaylights(ctx: LandmarkKitContext) {
  const root = new Group();
  root.name = "waylights";
  const count = WAYLIGHTS.length;
  const posts = tag(new InstancedMesh(unpack(WAYLIGHT_MESH), new MeshLambertMaterial({ vertexColors: true }), count), "prop", "waylights");
  const light = tag(new InstancedMesh(halo(), new MeshBasicMaterial({ vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false }), count * 2), "fx", "waylights");
  posts.castShadow = posts.receiveShadow = true;
  root.add(posts, light);

  const up = new Vector3(0, 1, 0), front = new Vector3(0, 0, 1), one = new Vector3(1, 1, 1);
  const flames: Vector3[] = [], pools: { at: Vector3; turn: Quaternion }[] = [];
  const m = new Matrix4(), q = new Quaternion(), v = new Vector3(), size = new Vector3(), c = new Color();
  WAYLIGHTS.forEach((w, i) => {
    const y = ctx.h(w.x, w.z) - 0.06;
    m.compose(v.set(w.x, y, w.z), q.setFromAxisAngle(up, w.yaw), one);
    posts.setMatrixAt(i, m);
    ctx.col?.circle(w.x, w.z, 0.22);
    const flame = new Vector3(...WAYLIGHT_FLAME).applyMatrix4(m);
    flames.push(flame);
    // the pool lies along the slope under the lantern
    const e = 1.2, slope = new Vector3(ctx.h(flame.x - e, flame.z) - ctx.h(flame.x + e, flame.z), 2 * e, ctx.h(flame.x, flame.z - e) - ctx.h(flame.x, flame.z + e)).normalize();
    pools.push({ at: new Vector3(flame.x, ctx.h(flame.x, flame.z), flame.z).addScaledVector(slope, 0.09), turn: new Quaternion().setFromUnitVectors(front, slope) });
  });
  posts.computeBoundingSphere();

  let key = "", woken = new Set<string>(), keyT = 0, last = 0;
  const flare = WAYLIGHTS.map(() => -1); // seconds since this light flared; below zero is a wait, FLARE and over is calm
  const calm = () => flare.fill(FLARE);
  const night = () => Math.max(0, Math.min(1, ((ctx.M.window as { emissiveIntensity?: number }).emissiveIntensity ?? 0) / 1.6 - 0.09));

  function wake(i: number) {
    woken.add(WAYLIGHTS[i].id);
    store.set(key, JSON.stringify([...woken]));
    flare[i] = 0;
    // the last one: a flare runs from the far end back to the gate, the way home
    if (woken.size === count) for (let k = 0; k < count; k++) if (k !== i) flare[k] = -STEP * (count - k) - 0.5;
  }

  function step(eye: Vector3, turn: Quaternion, dir: Vector3, now: number) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    keyT -= dt;
    if (keyT <= 0) {
      keyT = 0.5;
      const k = saveKey();
      if (k !== key) { key = k; woken = readWaylights(store.get(k)); calm(); }
    }
    const i = nearWaylight(eye.x, eye.z, dir.x, dir.z);
    if (i >= 0 && !woken.has(WAYLIGHTS[i].id)) wake(i);
    const dark = night(), t = now / 1000;
    WAYLIGHTS.forEach((w, k) => {
      flare[k] = Math.min(FLARE, flare[k] + dt);
      const on = woken.has(w.id), burst = on && flare[k] >= 0 ? (1 - flare[k] / FLARE) ** 2 : 0;
      const flicker = 1 + Math.sin(t * 7 + k * 2.1) * 0.04 + Math.sin(t * 11.3 + k) * 0.03;
      const glow = on ? (0.75 + 0.35 * dark) * flicker + burst * 0.9 : EMBER * (1.6 + dark) * (0.75 + 0.25 * Math.sin(t * 1.6 + k));
      c.copy(on ? AMBER : COAL).multiplyScalar(glow);
      light.setColorAt(k * 2, c);
      const r = on ? 0.95 + 0.55 * dark + burst * 1.2 : 0.4;
      // drawn clear of the housing on the near side, so the roof does not cut it
      v.copy(eye).sub(flames[k]).setLength(0.55).add(flames[k]);
      light.setMatrixAt(k * 2, m.compose(v, turn, size.setScalar(r)));
      light.setColorAt(k * 2 + 1, c.copy(AMBER).multiplyScalar(on ? (0.08 + 0.42 * dark) * flicker + burst * 0.4 : 0));
      light.setMatrixAt(k * 2 + 1, m.compose(pools[k].at, pools[k].turn, size.setScalar(on ? 4.4 + burst * 2 : 0.001)));
    });
    light.instanceMatrix.needsUpdate = true;
    light.instanceColor!.needsUpdate = true;
  }

  const eye = new Vector3(), dir = new Vector3(), turn = new Quaternion(), scale = new Vector3();
  calm();
  step(eye.set(0, 1e4, 1e4), turn, dir.set(0, 0, 1), 0);
  light.boundingSphere = posts.boundingSphere!.clone();
  light.boundingSphere.radius += 6;
  // the posts are drawn whenever one is in view, which is the only time any of this can be seen
  posts.onBeforeRender = (_r, _s, camera: Camera) => {
    camera.matrixWorld.decompose(eye, turn, scale);
    camera.getWorldDirection(dir);
    step(eye, turn, dir, performance.now());
  };
  root.userData.waylights = () => ({ woken: [...woken], night: night(), flare: [...flare] });
  return root;
}
