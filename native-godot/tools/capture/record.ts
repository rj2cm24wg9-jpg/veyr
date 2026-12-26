/**
 * Records a posed three.js figure of the browser game as one skinned mesh, one skeleton and a set of sampled clips.
 *
 * The page (page.ts) drives the shipped classes themselves (Mob, Npc, the bosses, the hero's rig), so nothing about how a
 * figure looks or moves is written down twice: this file only watches. It knows three.js and nothing about the game.
 */
import * as THREE from "three";

export const FPS = 30;

export type Action = {
  name: string;
  /** a looping clip: `period` gives its length when the figure knows it (a mixer's clip), else it is looked for */
  loop?: boolean;
  period?: () => number | undefined;
  /** seconds recorded (one-shots), or the longest loop looked for */
  dur: number;
  /** seconds run before recording starts */
  settle?: number;
  begin?: () => void;
  step: (dt: number, t: number) => void;
  /** seconds from the clip's start to the blow, where the game has one */
  strike?: number;
  /** ground speed in m/s at which the clip is played at rate 1 */
  ref?: number;
  meta?: Record<string, unknown>;
};
export type Subject = {
  id: string;
  root: THREE.Object3D;
  actions: Action[];
  /** named nodes the game hangs things on */
  sockets?: Record<string, THREE.Object3D | undefined>;
  height?: number;
  /** bones folded into their parent, frozen as they are in the first pose (fingers of far-off people) */
  fold?: RegExp;
  /** meshes left out */
  skip?: (m: THREE.Mesh) => boolean;
  /** which colour slot of the person a vertex takes: filled in by the page */
  slotOf?: (m: THREE.Mesh, vertex: number) => [slot: number, r: number, g: number, b: number] | null;
  meta?: Record<string, unknown>;
  /** the largest side of the picture kept for this figure */
  atlas?: number;
  /** run after the last clip, before colours are read (lights that only burn in a fight are lit here) */
  finish?: () => void;
  /** parts to put on: welded to the same skeleton after the figure itself */
  pieces?: (rig: Rigged, body: Welded) => Record<string, Piece>;
};
/** `tuck`: how far each vertex of the body draws in under the piece (indices into the body, then offsets) */
export type Piece = { mesh: Welded; tuck?: [index: number[], delta: number[]] };

type Pixels = { w: number; h: number; data: Uint8Array };
let renderer: THREE.WebGLRenderer;
export const useRenderer = (r: THREE.WebGLRenderer) => void (renderer = r);

// ------------------------------------------------------------------------------------------------ pictures

const pixelCache = new Map<string, Pixels>();
/** The picture as the shader sees it, in uv order (row 0 is v = 0), sRGB bytes. Compressed textures included. */
export function pixels(tex: THREE.Texture, max = 1024, srgb = true): Pixels {
  const key = tex.uuid + max + srgb;
  const hit = pixelCache.get(key);
  if (hit) return hit;
  const img = tex.image as { width: number; height: number };
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace, depthBuffer: false });
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, enc: { value: srgb ? 1 : 0 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `uniform sampler2D map; uniform float enc; varying vec2 vUv;
      void main() { vec4 c = texture2D(map, vUv); vec3 s = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c.rgb));
      gl_FragColor = vec4(enc > 0.5 ? s : c.rgb, c.a); }`,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  const cam = new THREE.Camera();
  // the wrap and the uv transform are applied to the uvs, not here
  const data = new Uint8Array(w * h * 4);
  const old = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(scene, cam);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, data);
  renderer.setRenderTarget(old);
  rt.dispose();
  mat.dispose();
  const out = { w, h, data };
  pixelCache.set(key, out);
  return out;
}

function sample(p: Pixels, u: number, v: number, out: number[]) {
  u -= Math.floor(u);
  v -= Math.floor(v);
  const x = Math.min(p.w - 1, Math.floor(u * p.w)), y = Math.min(p.h - 1, Math.floor(v * p.h));
  const i = (y * p.w + x) * 4;
  out[0] = p.data[i];
  out[1] = p.data[i + 1];
  out[2] = p.data[i + 2];
  out[3] = p.data[i + 3];
  return out;
}
const toLinear = (b: number) => { const s = b / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const toSrgb = (c: number) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)));

// ------------------------------------------------------------------------------------------------ the figure's nodes

export type Kept = { name: string; node: THREE.Object3D; parent: number; bind: THREE.Matrix4 | null };
export type Rigged = { kept: Kept[]; byNode: Map<THREE.Object3D, number>; ref: Map<THREE.Object3D, THREE.Matrix4>; folded: Map<THREE.Object3D, number>; unit: number };

type Std = THREE.MeshStandardMaterial;
const mats = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material : [m.material]) as Std[];
const isMesh = (o: THREE.Object3D): o is THREE.Mesh => (o as THREE.Mesh).isMesh && !(o as unknown as { isInstancedMesh?: boolean }).isInstancedMesh;
function shown(o: THREE.Object3D, root: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    if (!p.visible) return false;
    if (p === root) return true;
  }
  return false; // taken off the figure
}
const drawn = (m: THREE.Mesh) => m.geometry.drawRange.count > 0 && mats(m).some((x) => x && x.visible !== false);
const clean = (s: string) => s.replace(/[:/.@%"\s]+/g, "_");

type Frames = { action: Action; len: number; step: number; loop: boolean; mats: Float32Array[]; vis: Uint8Array[] };

/** Everything the page needs back from one figure. */
export function record(sub: Subject) {
  const scene = new THREE.Scene();
  scene.add(sub.root);
  scene.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  const nodes: THREE.Object3D[] = [];
  const at = new Map<THREE.Object3D, number>();
  const want = (o: THREE.Object3D | null) => {
    if (!o || o === scene || at.has(o)) return;
    want(o.parent);
    at.set(o, nodes.length);
    nodes.push(o);
  };
  want(sub.root);
  for (const s of Object.values(sub.sockets ?? {})) if (s) want(s);
  sub.root.traverse((o) => {
    if (!isMesh(o) || !drawn(o) || sub.skip?.(o) || !o.geometry.getAttribute("position")) return;
    meshes.push(o);
    want(o);
    const sm = o as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh) for (const b of sm.skeleton.bones) want(b);
  });

  const snap = () => {
    scene.updateMatrixWorld(true);
    const f = new Float32Array(nodes.length * 16);
    for (let i = 0; i < nodes.length; i++) f.set(nodes[i].matrixWorld.elements, i * 16);
    const v = new Uint8Array(meshes.length);
    for (let i = 0; i < meshes.length; i++) v[i] = shown(meshes[i], sub.root) ? 1 : 0;
    return [f, v] as const;
  };

  const all: Frames[] = [];
  for (const a of sub.actions) {
    a.begin?.();
    for (let t = 0, n = Math.round((a.settle ?? (a.loop ? 2.5 : 0)) * FPS); n > 0; n--) a.step(1 / FPS, (t += 1 / FPS));
    const fr: Frames = { action: a, len: a.dur, step: 1 / FPS, loop: !!a.loop, mats: [], vis: [] };
    if (a.loop) {
      const known = a.period?.();
      let t = (a.settle ?? 2.5);
      if (known && known > 0.05 && known < 20) {
        const n = Math.max(2, Math.round(known * FPS));
        fr.len = known;
        fr.step = known / n;
        for (let i = 0; i <= n; i++) {
          const [f, v] = snap();
          fr.mats.push(f);
          fr.vis.push(v);
          a.step(fr.step, (t += fr.step));
        }
        close(fr, 2);
      } else {
        const n = Math.round(a.dur * FPS);
        for (let i = 0; i <= n; i++) {
          const [f, v] = snap();
          fr.mats.push(f);
          fr.vis.push(v);
          a.step(1 / FPS, (t += 1 / FPS));
        }
        findLoop(fr);
      }
    } else {
      const n = Math.max(1, Math.round(a.dur * FPS));
      fr.step = a.dur / n;
      let t = 0;
      for (let i = 0; i <= n; i++) {
        const [f, v] = snap();
        fr.mats.push(f);
        fr.vis.push(v);
        a.step(fr.step, (t += fr.step));
      }
    }
    all.push(fr);
  }

  // ---------------------------------------------------------------- which nodes become bones
  const seen = meshes.map((_, i) => all.some((fr) => fr.vis.some((v) => v[i])));
  const blinks = meshes.map((_, i) => seen[i] && all.some((fr) => fr.vis.some((v) => !v[i])));
  const used = new Set<THREE.Object3D>();
  const needed = new Set<THREE.Object3D>([sub.root, ...Object.values(sub.sockets ?? {}).filter((s): s is THREE.Object3D => !!s)]);
  meshes.forEach((m, i) => {
    if (!seen[i]) return;
    const sm = m as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh) for (const b of weighted(sm)) used.add(b);
    else {
      used.add(m);
      if (blinks[i]) needed.add(m);
    }
  });
  const moves = new Set<THREE.Object3D>();
  const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), first = new Map<THREE.Object3D, THREE.Matrix4>();
  const local = (f: Float32Array, i: number, out: THREE.Matrix4) => {
    out.fromArray(f, i * 16);
    const p = nodes[i].parent, pi = p ? at.get(p) : undefined;
    return pi === undefined ? out : out.premultiply(m1.fromArray(f, pi * 16).invert());
  };
  for (const fr of all) for (const f of fr.mats) for (let i = 0; i < nodes.length; i++) {
    if (moves.has(nodes[i])) continue;
    local(f, i, m0);
    const had = first.get(nodes[i]);
    if (!had) { first.set(nodes[i], m0.clone()); continue; }
    const size = Math.cbrt(Math.abs(had.determinant())) || 1;
    for (let k = 0; k < 16; k++) if (Math.abs(had.elements[k] - m0.elements[k]) > (k > 11 ? 0.0015 * (nodes[i] === sub.root ? 1 : Math.max(size, 0.2)) : 0.003 * size)) { moves.add(nodes[i]); break; }
  }
  const kept: Kept[] = [];
  const byNode = new Map<THREE.Object3D, number>();
  const folded = new Map<THREE.Object3D, number>();
  const names = new Set<string>();
  const holds = (o: THREE.Object3D): boolean => used.has(o) || needed.has(o) || o.children.some(holds);
  const skew = (o: THREE.Object3D) => Math.max(o.scale.x, o.scale.y, o.scale.z) > 1.001 * Math.min(o.scale.x, o.scale.y, o.scale.z);
  const walk = (o: THREE.Object3D, parent: number) => {
    let mine = parent;
    if (at.has(o) && holds(o)) {
      const bone = (o as THREE.Bone).isBone;
      const fold = parent >= 0 && bone && !!sub.fold?.test(o.name) && !needed.has(o);
      const keep = needed.has(o) || (!fold && ((bone && used.has(o)) || moves.has(o) || (skew(o) && !isMesh(o))));
      if (keep) {
        let name = o === sub.root ? "Figure" : clean(o.name || "node");
        while (names.has(name)) name += "_";
        names.add(name);
        mine = kept.length;
        kept.push({ name, node: o, parent, bind: null });
        byNode.set(o, mine);
      } else if (parent >= 0) folded.set(o, parent);
    } else return;
    for (const c of o.children) walk(c, mine);
  };
  walk(sub.root, -1);

  // the pose everything is measured from: the first frame of the first clip
  const ref = new Map<THREE.Object3D, THREE.Matrix4>();
  nodes.forEach((o, i) => ref.set(o, new THREE.Matrix4().fromArray(all[0].mats[0], i * 16)));

  sub.finish?.();
  const rig: Rigged = { kept, byNode, ref, folded, unit: 1 };
  const solid = meshes.filter((_, i) => seen[i]);
  const mesh = weld(rig, solid, sub);

  // ---------------------------------------------------------------- clips
  const bin: Uint8Array[] = [];
  let size = 0;
  const put = (a: ArrayLike<number> & ArrayBufferView) => {
    const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), off = size;
    const pad = (4 - (b.byteLength % 4)) % 4;
    bin.push(b, new Uint8Array(pad));
    size += b.byteLength + pad;
    return off;
  };
  const rest = kept.map((k) => decompose(localIn(ref.get(k.node)!, k.parent < 0 ? null : ref.get(kept[k.parent].node)!)));
  const tracksOf = (fr: Frames) => kept.map((k, bi) => {
    const i = at.get(k.node)!, pi = k.parent < 0 ? -1 : at.get(kept[k.parent].node)!;
    const mi = blinks.length && isMesh(k.node) ? meshes.indexOf(k.node) : -1;
    const blink = mi >= 0 && blinks[mi];
    const pos: number[] = [], rot: number[] = [], scl: number[] = [];
    const last = new THREE.Quaternion(rest[bi][3], rest[bi][4], rest[bi][5], rest[bi][6]);
    fr.mats.forEach((f, fi) => {
      m0.fromArray(f, i * 16);
      if (pi >= 0) m0.premultiply(m1.fromArray(f, pi * 16).invert());
      const d = decompose(m0);
      const q = new THREE.Quaternion(d[3], d[4], d[5], d[6]);
      if (q.dot(last) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      last.copy(q);
      pos.push(d[0], d[1], d[2]);
      rot.push(q.x, q.y, q.z, q.w);
      const on = !blink || fr.vis[fi][mi] ? 1 : 0.0001;
      scl.push(d[7] * on, d[8] * on, d[9] * on);
    });
    return { pos, rot, scl };
  });
  const recorded = all.map((fr) => ({ fr, tracks: tracksOf(fr) }));
  // a bone that never leaves its rest needs no track; one that leaves it in any clip is held in all of them
  const world = kept.map((k) => Math.cbrt(Math.abs((k.parent < 0 ? ref.get(k.node)! : ref.get(kept[k.parent].node)!).determinant())) || 1);
  const varies = kept.map((_, b) => {
    const off = (get: "pos" | "rot" | "scl", base: number[], tol: number) => recorded.some(({ tracks }) => { const v = tracks[b][get]; for (let i = 0; i < v.length; i++) if (Math.abs(v[i] - base[i % base.length]) > tol) return true; return false; });
    return { pos: off("pos", rest[b].slice(0, 3), 0.0015 / Math.max(world[b], 1e-6)), rot: off("rot", rest[b].slice(3, 7), 0.002), scl: off("scl", rest[b].slice(7, 10), 0.004 * Math.max(...rest[b].slice(7, 10))) };
  });
  const clips = recorded.map(({ fr, tracks }) => {
    const out: { bone: number; type: "pos" | "rot" | "scl"; n: number; keys: number; values: number }[] = [];
    tracks.forEach((t, b) => {
      for (const type of ["pos", "rot", "scl"] as const) {
        if (!varies[b][type]) continue;
        const w = type === "rot" ? 4 : 3;
        const tol = type === "rot" ? 0.0022 : type === "pos" ? 0.0012 / Math.max(world[b], 1e-6) : 0.003 * Math.max(...rest[b].slice(7, 10));
        const [keys, vals] = thin(t[type], w, tol);
        out.push({ bone: b, type, n: keys.length, keys: put(new Uint16Array(keys)), values: put(new Float32Array(vals)) });
      }
    });
    const a = fr.action;
    return { name: a.name, loop: fr.loop, len: fr.len, step: fr.step, frames: fr.mats.length, strike: a.strike ?? -1, ref: a.ref ?? 0, meta: a.meta ?? {}, tracks: out };
  });

  // how much room the figure takes at rest, and in all it does
  const boxOf = (f: Float32Array, box: number[]) => {
    const skin = kept.map((k) => new THREE.Matrix4().fromArray(f, at.get(k.node)! * 16).multiply(k.bind!));
    const n = mesh.pos.length / 3, every = Math.max(1, Math.floor(n / 500));
    for (let i = 0; i < n; i += every) {
      const x = [0, 0, 0];
      for (let c = 0; c < 4; c++) {
        const w = mesh.weights[i * 4 + c];
        if (!w) continue;
        _v.fromArray(mesh.pos, i * 3).applyMatrix4(skin[mesh.bones[i * 4 + c]]);
        x[0] += _v.x * w; x[1] += _v.y * w; x[2] += _v.z * w;
      }
      for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], x[k]); box[k + 3] = Math.max(box[k + 3], x[k]); }
    }
    return box;
  };
  const none = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const restBox = boxOf(all[0].mats[0], none()), room = none();
  for (const fr of all) for (let i = 0; i < 4; i++) boxOf(fr.mats[Math.round((i / 3) * (fr.mats.length - 1))], room);

  const head = {
    restBox, room,
    id: sub.id, height: sub.height ?? 0, meta: sub.meta ?? {},
    bones: kept.map((k, i) => ({ name: k.name, parent: k.parent, rest: rest[i] })),
    binds: kept.map((k) => (k.bind ? k.bind.toArray() : null)),
    sockets: Object.fromEntries(Object.entries(sub.sockets ?? {}).filter(([, o]) => o && byNode.has(o)).map(([n, o]) => [n, kept[byNode.get(o!)!].name])),
    mesh: packMesh(mesh, put), clips,
  };
  scene.remove(sub.root);
  return { head, bin: join(bin, size), picture: mesh.picture, rig, scene, body: mesh };
}

export const join = (parts: Uint8Array[], size: number) => {
  const out = new Uint8Array(size);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
};
export type Welded = { pos: number[]; nor: number[]; col: number[]; mat: number[]; uv: number[]; bones: number[]; weights: number[]; index: number[]; src: number[]; textured: boolean; twoSided: boolean; opacity: number; picture: Pixels | null };
export const packMesh = (m: Welded, put: (a: ArrayLike<number> & ArrayBufferView) => number) => ({
  verts: m.pos.length / 3, indices: m.index.length, textured: m.textured, twoSided: m.twoSided, opacity: m.opacity,
  pos: put(new Float32Array(m.pos)), nor: put(new Float32Array(m.nor)), col: put(new Uint8Array(m.col)), mat: put(new Uint8Array(m.mat)),
  uv: put(new Float32Array(m.uv)), bones: put(new Uint16Array(m.bones)), weights: put(new Float32Array(m.weights)), index: put(new Uint32Array(m.index)),
});

/** Pieces in one file of their own, beside the figure's. */
export function packPieces(pieces: Record<string, Piece>) {
  const bin: Uint8Array[] = [];
  let size = 0;
  const put = (a: ArrayLike<number> & ArrayBufferView) => {
    const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), off = size, pad = (4 - (b.byteLength % 4)) % 4;
    bin.push(b, new Uint8Array(pad));
    size += b.byteLength + pad;
    return off;
  };
  const head = Object.fromEntries(Object.entries(pieces).map(([n, p]) => [n, { mesh: packMesh(p.mesh, put), tuck: p.tuck ? { n: p.tuck[0].length, index: put(new Uint32Array(p.tuck[0])), delta: put(new Float32Array(p.tuck[1])) } : null }]));
  return { head, bin: join(bin, size) };
}

const localIn = (m: THREE.Matrix4, parent: THREE.Matrix4 | null) => (parent ? parent.clone().invert().multiply(m) : m.clone());
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
function decompose(m: THREE.Matrix4) {
  m.decompose(_p, _q, _s);
  return [_p.x, _p.y, _p.z, _q.x, _q.y, _q.z, _q.w, _s.x, _s.y, _s.z];
}

function weighted(sm: THREE.SkinnedMesh) {
  const out = new Set<THREE.Bone>();
  const si = sm.geometry.getAttribute("skinIndex"), sw = sm.geometry.getAttribute("skinWeight");
  for (let i = 0; i < si.count; i++) for (let c = 0; c < 4; c++) if (sw.getComponent(i, c) > 0.004) out.add(sm.skeleton.bones[si.getComponent(i, c)]);
  return out;
}

/** Spreads what is left between the last frame and the first over the end of the loop, so it closes without a step. */
function close(fr: Frames, tail: number) {
  const n = fr.mats.length - 1, a = fr.mats[0], b = fr.mats[n];
  const from = Math.max(1, n - Math.max(tail, Math.round(n * 0.3)));
  const diff = new Float32Array(a.length);
  let worst = 0;
  for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs((diff[i] = a[i] - b[i])));
  if (worst < 1e-5) { fr.mats[n] = a.slice(); return; }
  for (let f = from; f <= n; f++) {
    const x = (f - from) / Math.max(1, n - from), k = x * x * (3 - 2 * x);
    const m = fr.mats[f];
    for (let i = 0; i < m.length; i++) m[i] += diff[i] * k;
  }
  fr.mats[n] = a.slice();
}

/** Finds the length after which the figure is back where it started, going the same way. */
function findLoop(fr: Frames) {
  const F = fr.mats, n = F.length - 2;
  const gap = (i: number, j: number) => {
    let s = 0;
    const a = F[i], b = F[j];
    for (let k = 0; k < a.length; k++) { const d = a[k] - b[k]; s += d * d; }
    return s;
  };
  const min = Math.min(n - 1, Math.round(0.3 * FPS));
  let best = n, score = Infinity, spread = 0;
  const list: [number, number][] = [];
  for (let p = 1; p < n; p++) spread = Math.max(spread, gap(0, p));
  for (let p = min; p < n; p++) {
    const s = gap(0, p) + gap(1, p + 1);
    list.push([p, s]);
    if (s < score) { score = s; best = p; }
  }
  // the shortest length nearly as good as the best is the true period (a longer one is only a few of them)
  for (const [p, s] of list) if (s <= score + spread * 0.012) {
    let q = p;
    while (q + 1 < n && gap(0, q + 1) + gap(1, q + 2) < gap(0, q) + gap(1, q + 1)) q++;
    best = q;
    break;
  }
  if (spread < 1e-7) best = min;
  fr.mats.length = best + 1;
  fr.vis.length = best + 1;
  fr.len = best * fr.step;
  close(fr, 3);
}

/** Leaves out the keys that lie on the line between their neighbours. */
function thin(v: number[], w: number, tol: number): [number[], number[]] {
  const n = v.length / w;
  const flat = (() => { for (let i = w; i < v.length; i++) if (Math.abs(v[i] - v[i % w]) > tol) return false; return true; })();
  if (flat) return [[0], v.slice(0, w).map(r)];
  const keys = [0];
  let a = 0;
  while (a < n - 1) {
    let b = Math.min(n - 1, a + 1);
    for (let c = b + 1; c < n && c - a <= 12; c++) {
      let ok = true;
      for (let i = a + 1; i < c && ok; i++) {
        const k = (i - a) / (c - a);
        for (let j = 0; j < w; j++) if (Math.abs(v[a * w + j] + (v[c * w + j] - v[a * w + j]) * k - v[i * w + j]) > tol) { ok = false; break; }
      }
      if (!ok) break;
      b = c;
    }
    keys.push(b);
    a = b;
  }
  return [keys, keys.flatMap((k) => v.slice(k * w, k * w + w).map(r))];
}
const r = (x: number) => Math.round(x * 1e4) / 1e4 || 0;

// ------------------------------------------------------------------------------------------------ the body

type Look = { map: THREE.Texture | null; bake: boolean };
/** How far a picture is from being a palette of flat or evenly graded swatches, in bytes: small means the vertices can carry it. */
function swatchError(m: THREE.Mesh, map: THREE.Texture) {
  const g = m.geometry, uv = g.getAttribute(map.channel ? "uv" + map.channel : "uv");
  if (!uv) return 0;
  const px = pixels(map), idx = g.index, n = (idx ? idx.count : uv.count) / 3;
  const c = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], q = [0, 0, 0, 0], t = new THREE.Vector2();
  const every = Math.max(1, Math.floor(n / 1500));
  let sum = 0, cnt = 0;
  for (let f = 0; f < n; f += every) {
    const ids = [0, 1, 2].map((k) => (idx ? idx.getX(f * 3 + k) : f * 3 + k));
    const p = ids.map((i) => { t.fromBufferAttribute(uv as THREE.BufferAttribute, i); map.updateMatrix(); t.applyMatrix3(map.matrix); return [t.x, t.y]; });
    p.forEach(([u, v], k) => sample(px, u, v, c[k]));
    for (const [a, b, d] of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]]) {
      sample(px, p[0][0] * a + p[1][0] * b + p[2][0] * d, p[0][1] * a + p[1][1] * b + p[2][1] * d, q);
      for (let k = 0; k < 3; k++) sum += Math.abs(q[k] - (c[0][k] * a + c[1][k] * b + c[2][k] * d));
      cnt += 3;
    }
  }
  return cnt ? sum / cnt : 0;
}

const _v = new THREE.Vector3(), _n = new THREE.Vector3();

/** Merges the given meshes into one, in the bind space of the kept bones. Fills in `rig.kept[].bind`. */
export const weld = (rig: Rigged, meshes: THREE.Mesh[], sub: Pick<Subject, "slotOf" | "atlas" | "skip">): Welded => tidy(weldRaw(rig, meshes, sub));
/** The same with every vertex of every mesh still in its place. */
export function weldRaw(rig: Rigged, meshes: THREE.Mesh[], sub: Pick<Subject, "slotOf" | "atlas" | "skip">): Welded {
  const { kept, byNode, folded, ref } = rig;
  const w: Welded = { pos: [], nor: [], col: [], mat: [], uv: [], bones: [], weights: [], index: [], src: [], textured: false, twoSided: false, opacity: 1, picture: null };
  const home = (o: THREE.Object3D) => { for (let p: THREE.Object3D | null = o; p; p = p.parent) { const i = byNode.get(p); if (i !== undefined) return i; } return 0; };
  const world = (o: THREE.Object3D) => ref.get(o) ?? o.matrixWorld;
  // bind matrices of the skinned bones first: rigid pieces settle for what is there
  const skinned = meshes.filter((m) => (m as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh[];
  const inverse = new Map<THREE.Object3D, THREE.Matrix4>();
  for (const sm of skinned) sm.skeleton.bones.forEach((b, i) => { if (!inverse.has(b)) inverse.set(b, sm.skeleton.boneInverses[i].clone()); });
  // one even scale brings the bind pose to metres, whatever unit its file was made in
  if (skinned.length && kept.every((k) => !k.bind)) {
    const b = [...inverse.keys()].find((x) => byNode.has(x));
    if (b) rig.unit = Math.cbrt(Math.abs(world(b).clone().multiply(inverse.get(b)!).determinant())) || 1;
  }
  const shrink = new THREE.Matrix4().makeScale(1 / rig.unit, 1 / rig.unit, 1 / rig.unit);
  for (const k of kept) if (!k.bind) k.bind = inverse.has(k.node) ? inverse.get(k.node)!.clone().multiply(shrink) : world(k.node).clone().invert();
  /** carries a point of a bone's own bind space into the space the welded body is stored in, through bone `to` */
  const carry = (from: THREE.Object3D, own: THREE.Matrix4, to: number) =>
    kept[to].bind!.clone().invert().multiply(world(kept[to].node).clone().invert()).multiply(world(from)).multiply(own);

  // pictures: painted ones are kept and packed together, palettes are read into the vertices
  const looks = new Map<THREE.Texture, Look>();
  const err = new Map<THREE.Texture, number>();
  for (const m of meshes) for (const mt of mats(m)) if (mt.map?.image) err.set(mt.map, Math.max(err.get(mt.map) ?? 0, swatchError(m, mt.map)));
  for (const [map, e] of err) looks.set(map, { map, bake: e < 5.5 });
  const paint = [...looks.values()].filter((l) => !l.bake).map((l) => l.map!);
  const max = sub.atlas ?? 1024;
  const cell = new Map<THREE.Texture, [number, number, number]>();
  if (paint.length) {
    const side = Math.ceil(Math.sqrt(paint.length)), size = Math.floor(max / side);
    const big = paint.length === 1 ? pixels(paint[0], max) : null;
    const pic: Pixels = big ?? { w: max, h: max, data: new Uint8Array(max * max * 4) };
    if (!big) paint.forEach((t, i) => {
      const p = pixels(t, size), ox = (i % side) * size, oy = Math.floor(i / side) * size;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const s = (Math.floor((y / size) * p.h) * p.w + Math.floor((x / size) * p.w)) * 4, d = ((oy + y) * max + ox + x) * 4;
        for (let k = 0; k < 4; k++) pic.data[d + k] = p.data[s + k];
      }
    });
    paint.forEach((t, i) => cell.set(t, big ? [0, 0, 1] : [((i % side) * size) / max, (Math.floor(i / side) * size) / max, size / max]));
    w.picture = pic;
    w.textured = true;
  }

  let both = 0, total = 0;
  const flips: [number, number][] = [];
  for (const m of meshes) {
    const g = m.geometry, sm = m as THREE.SkinnedMesh, skin = sm.isSkinnedMesh;
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const P = g.getAttribute("position"), N = g.getAttribute("normal"), C = g.getAttribute("color"), B = g.getAttribute("pbr");
    const base = w.pos.length / 3;
    const list = mats(m);
    // a bone's matrix into the welded space, per influence
    const into = new Map<number, { to: number; mat: THREE.Matrix4; nrm: THREE.Matrix3 }>();
    const rigid = skin ? null : (() => { const to = home(m); const mat = carry(m, new THREE.Matrix4(), to); return { to, mat, nrm: new THREE.Matrix3().getNormalMatrix(mat) }; })();
    const influence = (j: number) => {
      let e = into.get(j);
      if (!e) {
        const b = sm.skeleton.bones[j];
        const to = byNode.get(b) ?? folded.get(b) ?? home(b);
        const mat = carry(b, sm.skeleton.boneInverses[j].clone().multiply(sm.bindMatrix), to);
        into.set(j, (e = { to, mat, nrm: new THREE.Matrix3().getNormalMatrix(mat) }));
      }
      return e;
    };
    const SI = g.getAttribute("skinIndex"), SW = g.getAttribute("skinWeight");
    const groups = Array.isArray(m.material) && g.groups.length ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    const matOf = new Int16Array(P.count).fill(-1);
    const idx = g.index, count = idx ? idx.count : P.count;
    const tris: [number, number, number, number][] = [];
    for (const gr of groups) {
      const from = Math.max(gr.start, g.drawRange.start), to = Math.min(count, gr.start + gr.count, g.drawRange.start + g.drawRange.count);
      for (let i = from; i + 2 < to; i += 3) {
        const t = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k)) as [number, number, number];
        for (const v of t) matOf[v] = gr.materialIndex ?? 0;
        tris.push([...t, gr.materialIndex ?? 0]);
      }
    }
    const tint = new THREE.Color(), px = [0, 0, 0, 0], uvT = new THREE.Vector2();
    const flipped = (rigid ? rigid.mat : influence(skin ? SI.getX(0) : 0).mat).determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      const mt = list[Math.max(0, matOf[i])] ?? list[0];
      const pos = new THREE.Vector3(), nor = new THREE.Vector3(), bw = new Map<number, number>();
      if (rigid) {
        pos.fromBufferAttribute(P as THREE.BufferAttribute, i).applyMatrix4(rigid.mat);
        nor.fromBufferAttribute(N as THREE.BufferAttribute, i).applyMatrix3(rigid.nrm);
        bw.set(rigid.to, 1);
      } else {
        let sum = 0;
        for (let c = 0; c < 4; c++) sum += SW.getComponent(i, c) > 0.004 ? SW.getComponent(i, c) : 0;
        for (let c = 0; c < 4; c++) {
          const k = SW.getComponent(i, c);
          if (k <= 0.004) continue;
          const e = influence(SI.getComponent(i, c));
          pos.addScaledVector(_v.fromBufferAttribute(P as THREE.BufferAttribute, i).applyMatrix4(e.mat), k / sum);
          nor.addScaledVector(_n.fromBufferAttribute(N as THREE.BufferAttribute, i).applyMatrix3(e.nrm).normalize(), k / sum);
          bw.set(e.to, (bw.get(e.to) ?? 0) + k / sum);
        }
      }
      nor.normalize();
      w.pos.push(pos.x, pos.y, pos.z);
      w.nor.push(nor.x, nor.y, nor.z);
      const ws = [...bw].sort((a, b) => b[1] - a[1]);
      for (let c = 0; c < 4; c++) { w.bones.push(ws[c]?.[0] ?? 0); w.weights.push(ws[c]?.[1] ?? 0); }

      // colour: the material's own, the vertex's, and the palette's where that is all the picture was
      tint.copy(mt.color ?? new THREE.Color(1, 1, 1));
      if (C && mt.vertexColors) { tint.r *= C.getX(i); tint.g *= C.getY(i); tint.b *= C.getZ(i); }
      let u = -1, v = -1;
      const map = mt.map?.image ? mt.map : null;
      const UV = map ? g.getAttribute(map.channel ? "uv" + map.channel : "uv") : null;
      if (map && UV) {
        uvT.fromBufferAttribute(UV as THREE.BufferAttribute, i);
        map.updateMatrix();
        uvT.applyMatrix3(map.matrix);
        if (looks.get(map)!.bake) {
          sample(pixels(map), uvT.x, uvT.y, px);
          tint.r *= toLinear(px[0]); tint.g *= toLinear(px[1]); tint.b *= toLinear(px[2]);
        } else {
          const [ox, oy, k] = cell.get(map)!;
          u = ox + Math.min(1, Math.max(0, uvT.x < 0 || uvT.x > 1 ? uvT.x - Math.floor(uvT.x) : uvT.x)) * k;
          v = oy + Math.min(1, Math.max(0, uvT.y < 0 || uvT.y > 1 ? uvT.y - Math.floor(uvT.y) : uvT.y)) * k;
        }
      }
      // light of its own: an unlit material is all glow; an emissive one adds its colour, read as a share of the paint
      let glow = 0;
      if ((mt as unknown as { isMeshBasicMaterial?: boolean }).isMeshBasicMaterial) glow = 1;
      else if (mt.emissive && mt.emissiveIntensity > 0) {
        const e = mt.emissive.clone().multiplyScalar(mt.emissiveIntensity);
        if (mt.emissiveMap?.image && UV) { sample(pixels(mt.emissiveMap), uvT.x, uvT.y, px); e.r *= toLinear(px[0]); e.g *= toLinear(px[1]); e.b *= toLinear(px[2]); }
        const el = Math.max(e.r, e.g, e.b);
        if (el > 0.004) {
          const cl = Math.max(tint.r, tint.g, tint.b, 0.02);
          glow = Math.min(1, el / cl);
          if (u < 0) { tint.r = tint.r + e.r * 0.5; tint.g = tint.g + e.g * 0.5; tint.b = tint.b + e.b * 0.5; }
        }
      }
      const slot = sub.slotOf?.(m, i) ?? null;
      if (slot) tint.setRGB(slot[1], slot[2], slot[3]);
      w.col.push(toSrgb(tint.r), toSrgb(tint.g), toSrgb(tint.b), Math.round(glow * 255));
      const rim = /uRimK/.test(String(mt.onBeforeCompile)) || mt.userData.rim ? 1 : 0;
      const rough = B ? B.getX(i) : mt.roughness ?? 0.88, metal = B ? B.getY(i) : mt.metalness ?? 0;
      w.mat.push(Math.round(255 * Math.min(1, rough)), Math.round(255 * Math.min(1, metal)), rim ? 255 : 0, (slot ? slot[0] : 0) * 32);
      w.uv.push(u, v);
      w.src.push(base + i);
      if (mt.transparent && mt.opacity < 1) w.opacity = Math.min(w.opacity, mt.opacity);
    }
    const before = w.index.length;
    let dbl = false;
    for (const [a, b, c, mi] of tris) {
      if (a === b || b === c || a === c) continue;
      const mt = list[mi] ?? list[0];
      if (mt.visible === false) continue;
      dbl ||= mt.side === THREE.DoubleSide;
      // three winds its front faces the other way round from Godot
      if (flipped !== (mt.side === THREE.BackSide)) w.index.push(base + a, base + b, base + c);
      else w.index.push(base + a, base + c, base + b);
    }
    total += w.index.length - before;
    if (dbl) { both += w.index.length - before; flips.push([before, w.index.length]); }
  }
  // a few open pieces get a back of their own; a body that is mostly open is drawn from both sides
  if (both > total * 0.35) w.twoSided = true;
  else for (const [a, b] of flips) {
    const back = new Map<number, number>();
    const twin = (i: number) => {
      let j = back.get(i);
      if (j === undefined) {
        j = w.pos.length / 3;
        back.set(i, j);
        w.pos.push(...w.pos.slice(i * 3, i * 3 + 3));
        w.nor.push(-w.nor[i * 3], -w.nor[i * 3 + 1], -w.nor[i * 3 + 2]);
        w.col.push(...w.col.slice(i * 4, i * 4 + 4));
        w.mat.push(...w.mat.slice(i * 4, i * 4 + 4));
        w.uv.push(...w.uv.slice(i * 2, i * 2 + 2));
        w.src.push(w.src[i]);
        w.bones.push(...w.bones.slice(i * 4, i * 4 + 4));
        w.weights.push(...w.weights.slice(i * 4, i * 4 + 4));
      }
      return j;
    };
    for (let i = a; i < b; i += 3) w.index.push(twin(w.index[i]), twin(w.index[i + 2]), twin(w.index[i + 1]));
  }
  return w;
}

/** Drops vertices no triangle uses and joins the ones that are the same in everything. */
function tidy(w: Welded): Welded {
  const o: Welded = { ...w, pos: [], nor: [], col: [], mat: [], uv: [], bones: [], weights: [], index: [], src: [] };
  const seen = new Map<string, number>();
  for (const i of w.index) {
    const p3 = i * 3, p4 = i * 4, p2 = i * 2;
    const key = [w.pos[p3], w.pos[p3 + 1], w.pos[p3 + 2]].map((x) => Math.round(x * 2e4)).join() + "|" + [w.nor[p3], w.nor[p3 + 1], w.nor[p3 + 2]].map((x) => Math.round(x * 60)).join() + "|" +
      w.col.slice(p4, p4 + 4).join() + "|" + w.mat.slice(p4, p4 + 4).join() + "|" + Math.round(w.uv[p2] * 8192) + "," + Math.round(w.uv[p2 + 1] * 8192) + "|" + w.bones.slice(p4, p4 + 4).join() + "|" + w.weights.slice(p4, p4 + 4).map((x) => Math.round(x * 200)).join();
    let j = seen.get(key);
    if (j === undefined) {
      j = o.pos.length / 3;
      seen.set(key, j);
      o.pos.push(w.pos[p3], w.pos[p3 + 1], w.pos[p3 + 2]);
      o.nor.push(w.nor[p3], w.nor[p3 + 1], w.nor[p3 + 2]);
      o.col.push(...w.col.slice(p4, p4 + 4));
      o.mat.push(...w.mat.slice(p4, p4 + 4));
      o.uv.push(w.uv[p2], w.uv[p2 + 1]);
      o.src.push(w.src[i]);
      o.bones.push(...w.bones.slice(p4, p4 + 4));
      o.weights.push(...w.weights.slice(p4, p4 + 4));
    }
    o.index.push(j);
  }
  return o;
}
