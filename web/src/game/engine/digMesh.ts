import * as THREE from "three";
import { isOre, MATTER, type Matter } from "../data/strata.ts";
import { hash3 } from "../data/strata.ts";
import { type Cell, type DigField, LAMP } from "../world/digField.ts";
import { groundTexture } from "./ground.ts";

/**
 * Draws a DigField. The rules work in one-metre blocks; what is seen is a smooth skin over them. Each
 * corner of the block grid that touches both ground and air becomes one vertex, set at the average of the
 * places where ground meets air around it, so walls run straight and edges are worn round.
 *
 * Where the grass is untouched a vertex sits exactly on the terrain's own height, so the patch that
 * replaces the terrain's 2 m squares near a hole meets them without a seam. Only the 16 m pieces around a
 * change are ever rebuilt.
 */
export const PIECE = 16;
const N = PIECE + 2;
const LIGHT_REACH = 9;
const FADE = 0.74;

export type Lawn = { color: readonly [number, number, number]; splat: readonly [number, number, number] };
export type Built = {
  rock: { position: number[]; normal: number[]; color: number[]; dig: number[]; index: number[] };
  lawn: { position: number[]; normal: number[]; color: number[]; splat: number[]; index: number[] };
  /** Exposed ore: where a lump sits, which way it faces, and what it is. */
  ore: { x: number; y: number; z: number; nx: number; ny: number; nz: number; matter: Matter; light: number; key: number }[];
};
export type Piece = readonly [number, number, number];
export const pieceOf = ([i, j, l]: Cell): Piece => [Math.floor(i / PIECE), Math.floor(j / PIECE), Math.floor(l / PIECE)];

/** Is this 2 m terrain square drawn by the dig skin instead of the terrain? */
export function squareOpen(f: DigField, a: number, b: number) {
  for (let i = a * 2 - 1; i <= a * 2 + 2; i++) for (let l = b * 2 - 1; l <= b * 2 + 2; l++) {
    if (!f.touched(i, l)) continue;
    const top = Math.floor(f.height(i + 0.5, l + 0.5) + 0.5);
    for (let j = top - 3; j <= top + 2; j++) if (f.change(i, j, l) !== undefined) return true;
  }
  return false;
}

/** Daylight in the open blocks in and around a piece: 1 under the sky, fading with every block of the way in. */
export function daylight(f: DigField, [pi, pj, pl]: Piece) {
  const i0 = pi * PIECE - 1, j0 = pj * PIECE - 1, l0 = pl * PIECE - 1;
  const lo = [i0 - LIGHT_REACH, j0 - LIGHT_REACH, l0 - LIGHT_REACH], w = N + LIGHT_REACH * 2;
  const at = (i: number, j: number, l: number) => ((i - lo[0]) * w + (j - lo[1])) * w + (l - lo[2]);
  const sun = new Float32Array(w * w * w).fill(-1), glow = new Float32Array(w * w * w);
  const open: number[][] = [], edge: number[][] = [], lamps: number[][] = [];
  const see = (i: number, j: number, l: number) => {
    if (i < lo[0] || j < lo[1] || l < lo[2] || i >= lo[0] + w || j >= lo[1] + w || l >= lo[2] + w) return;
    const n = at(i, j, l);
    if (sun[n] !== -1) return;
    if (f.solid(i, j, l)) { sun[n] = -2; return; }
    const sky = f.sky(i, j, l);
    sun[n] = sky ? 1 : 0;
    if (f.change(i, j, l) === LAMP) lamps.push([i, j, l]);
    // the open air is not searched, only counted as light where a hole meets it
    (sky && f.depth(i, j, l) < -1.5 ? edge : open).push([i, j, l]);
    if (sky) edge.push([i, j, l]);
  };
  for (let i = i0; i < i0 + N; i++) for (let j = j0; j < j0 + N; j++) for (let l = l0; l < l0 + N; l++) see(i, j, l);
  for (let n = 0; n < open.length; n++) { const [i, j, l] = open[n]; for (const [a, b, c] of AROUND) see(i + a, j + b, l + c); }
  const spread = (from: number[][], field: Float32Array, fade: number) => {
    for (let q = from; q.length;) {
      const next: number[][] = [];
      for (const [i, j, l] of q) {
        const v = field[at(i, j, l)] * fade;
        if (v < 0.03) continue;
        for (const [a, b, c] of AROUND) {
          const x = i + a, y = j + b, z = l + c;
          if (x < lo[0] || y < lo[1] || z < lo[2] || x >= lo[0] + w || y >= lo[1] + w || z >= lo[2] + w) continue;
          const n = at(x, y, z);
          if (sun[n] < 0 || field[n] >= v) continue;
          field[n] = v;
          next.push([x, y, z]);
        }
      }
      q = next;
    }
  };
  spread(edge, sun, FADE);
  for (const [i, j, l] of lamps) glow[at(i, j, l)] = 1;
  spread(lamps, glow, 0.8);
  return (i: number, j: number, l: number): readonly [number, number] => { const n = at(i, j, l); return [Math.max(0, sun[n]), glow[n]]; };
}
const AROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;

const tint = new Map<Matter, THREE.Color>();
const tintOf = (m: Matter) => {
  let c = tint.get(m);
  if (!c) tint.set(m, c = new THREE.Color(isOre(m) ? MATTER.stone.color : MATTER[m].color).lerp(new THREE.Color(MATTER[m].color), isOre(m) ? 0.3 : 1));
  return c;
};

export function buildPiece(f: DigField, piece: Piece, lawnAt: (x: number, z: number) => Lawn): Built {
  const i0 = piece[0] * PIECE - 1, j0 = piece[1] * PIECE - 1, l0 = piece[2] * PIECE - 1;
  const out: Built = { rock: { position: [], normal: [], color: [], dig: [], index: [] }, lawn: { position: [], normal: [], color: [], splat: [], index: [] }, ore: [] };
  const solid = new Uint8Array(N * N * N), plain = new Uint8Array(N * N * N);
  const n3 = (a: number, b: number, c: number) => (a * N + b) * N + c;
  let filled = 0;
  for (let a = 0; a < N; a++) for (let c = 0; c < N; c++) for (let b = 0; b < N; b++) {
    const i = i0 + a, j = j0 + b, l = l0 + c, s = f.solid(i, j, l), n = n3(a, b, c);
    if (s) { solid[n] = 1; filled++; }
    // plain: exactly as nature left it, ground below the grass or sky above it
    if (f.change(i, j, l) === undefined && s === f.depth(i, j, l) > 0) plain[n] = 1;
  }
  if (!filled || filled === N * N * N) return out;
  const light = daylight(f, piece);
  const squares = new Map<number, boolean>();
  const drawn = (i: number, l: number) => {
    const a = Math.floor(i / 2), b = Math.floor(l / 2), k = a * 4096 + b;
    let v = squares.get(k);
    if (v === undefined) squares.set(k, v = squareOpen(f, a, b));
    return v;
  };

  type Vert = { p: [number, number, number]; n: [number, number, number]; lawn: boolean };
  const verts = new Map<number, Vert>();
  /** The skin's vertex at a grid corner; a, b, c index the block above-right-front of it. */
  const vert = (a: number, b: number, c: number): Vert => {
    const id = n3(a, b, c), known = verts.get(id);
    if (known) return known;
    const x = i0 + a, y = j0 + b, z = l0 + c;
    let all = true, nx = 0, ny = 0, nz = 0;
    for (let q = 0; q < 8; q++) {
      const da = (q & 1) - 1, db = ((q >> 1) & 1) - 1, dc = (q >> 2) - 1, n = n3(a + da, b + db, c + dc);
      if (!plain[n]) all = false;
      const s = solid[n] ? -1 : 1;
      nx += s * (da * 2 + 1); ny += s * (db * 2 + 1); nz += s * (dc * 2 + 1);
    }
    let v: Vert;
    if (all) {
      const h = f.height;
      const g: [number, number, number] = [h(x - 1, z) - h(x + 1, z), 2, h(x, z - 1) - h(x, z + 1)], m = Math.hypot(...g);
      v = { p: [x, h(x, z), z], n: [g[0] / m, g[1] / m, g[2] / m], lawn: true };
    } else {
      let sx = 0, sy = 0, sz = 0, count = 0, edge = false;
      for (let q = 0; q < 8; q++) for (let axis = 0; axis < 3; axis++) {
        if (q & (1 << axis)) continue;
        const o = [(q & 1) - 1, ((q >> 1) & 1) - 1, (q >> 2) - 1];
        const u = n3(a + o[0], b + o[1], c + o[2]);
        const t = n3(a + o[0] + (axis === 0 ? 1 : 0), b + o[1] + (axis === 1 ? 1 : 0), c + o[2] + (axis === 2 ? 1 : 0));
        if (solid[u] === solid[t]) continue;
        const px = x + o[0] + 0.5, py = y + o[1] + 0.5, pz = z + o[2] + 0.5;
        if (axis === 1 && plain[u] && plain[t]) { sx += px; sy += f.height(px, pz); sz += pz; edge = true; }
        else { sx += px + (axis === 0 ? 0.5 : 0); sy += py + (axis === 1 ? 0.5 : 0); sz += pz + (axis === 2 ? 0.5 : 0); }
        count++;
      }
      const m = Math.hypot(nx, ny, nz) || 1, rough = edge ? 0 : 0.16;
      const j = (s: number) => (hash3(x, y, z, s) - 0.5) * rough;
      count ||= 1;
      v = { p: [sx / count + j(91), sy / count + j(92) * 0.6, sz / count + j(93)], n: [nx / m, ny / m, nz / m], lawn: false };
    }
    verts.set(id, v);
    return v;
  };

  const rockIds = new Map<number, number>(), lawnIds = new Map<number, number>();
  const onRock = (a: number, b: number, c: number) => {
    const id = n3(a, b, c), known = rockIds.get(id);
    if (known !== undefined) return known;
    const v = vert(a, b, c), g = out.rock;
    let r = 0, gr = 0, bl = 0, rocky = 0, ground = 0, sun = 0, glow = 0, air = 0;
    for (let q = 0; q < 8; q++) {
      const da = a + (q & 1) - 1, db = b + ((q >> 1) & 1) - 1, dc = c + (q >> 2) - 1;
      if (solid[n3(da, db, dc)]) {
        const m = f.matter(i0 + da, j0 + db, l0 + dc)!, t = tintOf(m);
        r += t.r; gr += t.g; bl += t.b; rocky += MATTER[m].rock; ground++;
      } else { const [s, w] = light(i0 + da, j0 + db, l0 + dc); sun += s; glow += w; air++; }
    }
    ground ||= 1; air ||= 1;
    const shade = 0.88 + 0.24 * hash3(i0 + a, j0 + b, l0 + c, 95);
    // a corner deep in a nook sees less light
    const nook = 0.55 + 0.45 * Math.min(1, air / 4);
    const n = g.position.length / 3;
    g.position.push(...v.p); g.normal.push(...v.n);
    g.color.push(r / ground * shade, gr / ground * shade, bl / ground * shade);
    g.dig.push(rocky / ground, sun / air * nook, glow / air * nook);
    rockIds.set(id, n);
    return n;
  };
  const onLawn = (a: number, b: number, c: number) => {
    const id = n3(a, b, c), known = lawnIds.get(id);
    if (known !== undefined) return known;
    const v = vert(a, b, c), g = out.lawn, s = lawnAt(v.p[0], v.p[2]), n = g.position.length / 3;
    g.position.push(...v.p); g.normal.push(...v.n); g.color.push(...s.color); g.splat.push(...s.splat);
    lawnIds.set(id, n);
    return n;
  };

  for (let a = 1; a <= PIECE; a++) for (let b = 1; b <= PIECE; b++) for (let c = 1; c <= PIECE; c++) {
    const here = n3(a, b, c), i = i0 + a, j = j0 + b, l = l0 + c;
    for (let axis = 0; axis < 3; axis++) {
      const da = axis === 0 ? 1 : 0, db = axis === 1 ? 1 : 0, dc = axis === 2 ? 1 : 0;
      const there = n3(a + da, b + db, c + dc);
      if (solid[here] === solid[there]) continue;
      const up = solid[here] === 1;
      const lawn = plain[here] && plain[there];
      // untouched grass is the terrain's to draw, except in the squares beside a hole; its level sides have no area
      if (lawn && (axis !== 1 || !drawn(i, l))) continue;
      const put = lawn ? onLawn : onRock;
      const q = axis === 0 ? [put(a + 1, b, c), put(a + 1, b + 1, c), put(a + 1, b, c + 1), put(a + 1, b + 1, c + 1)]
        : axis === 1 ? [put(a, b + 1, c), put(a, b + 1, c + 1), put(a + 1, b + 1, c), put(a + 1, b + 1, c + 1)]
        : [put(a, b, c + 1), put(a + 1, b, c + 1), put(a, b + 1, c + 1), put(a + 1, b + 1, c + 1)];
      const idx = lawn ? out.lawn.index : out.rock.index;
      // the terrain splits its squares from (0,1) to (1,0); so does this
      if (up) idx.push(q[0], q[1], q[2], q[2], q[1], q[3]); else idx.push(q[0], q[2], q[1], q[2], q[3], q[1]);
      if (lawn) continue;
      const [oi, oj, ol] = up ? [i, j, l] : [i + da, j + db, l + dc];
      const m = f.matter(oi, oj, ol);
      if (!m || !isOre(m)) continue;
      const s = up ? 1 : -1, [ai, aj, al] = up ? [i + da, j + db, l + dc] : [i, j, l], lit = light(ai, aj, al);
      out.ore.push({ x: oi + 0.5 + da * s * 0.46, y: oj + 0.5 + db * s * 0.46, z: ol + 0.5 + dc * s * 0.46, nx: da * s, ny: db * s, nz: dc * s,
        matter: m, light: Math.max(lit[0], lit[1]), key: hash3(oi * 3 + da, oj * 3 + db, ol * 3 + dc, up ? 97 : 98) });
    }
  }
  return out;
}

/** Cut ground: loose earth or bare rock laid on from three sides, lit by the sky it can see and by lamps. */
export function digMaterial(lamp: { value: THREE.Vector4 }) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.name = "dug-ground";
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDigSoil: { value: groundTexture("soil") }, uDigRock: { value: groundTexture("rock") }, uDigLamp: lamp });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 dig;\nvarying vec3 vDig;\nvarying vec3 vDigW;\nvarying vec3 vDigN;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvDig = dig;\nvDigW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvDigN = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      uniform sampler2D uDigSoil; uniform sampler2D uDigRock; uniform vec4 uDigLamp;
      varying vec3 vDig; varying vec3 vDigW; varying vec3 vDigN;
      vec3 digBump = vec3(0.0);`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      {
        // where two walls meet back to back their normals can cancel out: never divide by that
        vec3 w = pow(abs(vDigN / max(length(vDigN), 0.001)), vec3(4.0));
        w = w / max(w.x + w.y + w.z, 0.001);
        vec4 e = texture2D(uDigSoil, vDigW.zy * 0.45) * w.x + texture2D(uDigSoil, vDigW.xz * 0.45) * w.y + texture2D(uDigSoil, vDigW.xy * 0.45) * w.z;
        vec4 rx = texture2D(uDigRock, vDigW.zy * 0.31), ry = texture2D(uDigRock, vDigW.xz * 0.31), rz = texture2D(uDigRock, vDigW.xy * 0.31);
        vec4 r = rx * w.x + ry * w.y + rz * w.z;
        float rock = smoothstep(0.3, 0.7, vDig.x + (r.a - e.a) * 0.35);
        vec4 t = mix(e, r, rock);
        diffuseColor.rgb *= 0.42 + 1.16 * t.r;
        vec2 b = (t.gb - 0.5) * 2.0;
        digBump = vec3(0.0, b.y, b.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(b.x, b.y, 0.0) * w.z;
      }`)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal += (viewMatrix * vec4(digBump, 0.0)).xyz * 0.9;\nnormal = dot(normal, normal) > 0.0001 ? normalize(normal) : vec3(0.0, 0.0, 1.0);")
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
      {
        float sky = vDig.y;
        reflectedLight.directDiffuse *= smoothstep(0.35, 1.0, sky);
        reflectedLight.indirectDiffuse *= 0.05 + 0.95 * sky * sky;
        // the dark is violet, never black; flame is amber
        vec3 toLamp = uDigLamp.xyz - vDigW;
        float far = length(toLamp);
        vec3 nw = vDigN + digBump * 0.9;
        nw /= max(length(nw), 0.001);
        float carried = uDigLamp.w * (1.0 - sky * 0.75) * (0.35 + 0.65 * max(0.0, dot(nw, toLamp / max(far, 0.01)))) * pow(max(0.0, 1.0 - far / 11.0), 2.0);
        vec3 lit = vec3(0.045, 0.038, 0.075) * (1.0 - sky) + vec3(1.35, 0.78, 0.36) * carried + vec3(1.5, 0.8, 0.34) * vDig.z * vDig.z;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * lit;
      }`);
  };
  mat.customProgramCacheKey = () => "dug-ground-2";
  return mat;
}

type Slot = { rock?: THREE.Mesh; lawn?: THREE.Mesh; built?: Built; changed: boolean };
const pid = ([a, b, c]: Piece) => a + "," + b + "," + c;

export class DigView {
  readonly group = new THREE.Group();
  /** xyz and strength of the light the player carries. */
  readonly lamp = { value: new THREE.Vector4(0, 0, 0, 0) };
  readonly rockMaterial = digMaterial(this.lamp);
  private slots = new Map<string, Slot>();
  private queue = new Map<string, Piece>();
  /** 2 m squares the digging has opened, and those whose terrain is hidden just now. */
  private open = new Map<string, readonly [number, number]>();
  private hidden = new Set<string>();
  private lumps: THREE.InstancedMesh | null = null;
  private lumpsStale = false;
  rebuildMs = 0;
  private readonly field: DigField;
  private readonly opts: { lawnMaterial: THREE.Material; lawnAt: (x: number, z: number) => Lawn; hide: (a: number, b: number, gone: boolean) => void; lump: THREE.BufferGeometry; maxLumps: number };

  constructor(field: DigField, opts: DigView["opts"]) {
    this.field = field;
    this.opts = opts;
    this.group.name = "dug-ground";
    this.group.visible = false;
  }
  /** The model of exposed ore, once it has loaded. */
  setLump(g: THREE.BufferGeometry) {
    this.opts.lump.dispose();
    this.opts.lump = g;
    if (this.lumps) this.lumps.geometry = g;
  }
  get pending() { return this.queue.size; }
  stats() {
    let triangles = 0, meshes = 0;
    for (const s of this.slots.values()) for (const m of [s.rock, s.lawn]) if (m) { meshes++; triangles += m.geometry.index!.count / 3; }
    return { meshes, triangles, lumps: this.lumps?.count ?? 0, rebuildMs: this.rebuildMs, pending: this.queue.size };
  }

  /** Marks what one changed block alters. Light carries further than shape, so its pieces follow behind. */
  touch(c: Cell) {
    const f = this.field, a0 = Math.floor(c[0] / 2), b0 = Math.floor(c[2] / 2);
    for (let a = a0 - 1; a <= a0 + 1; a++) for (let b = b0 - 1; b <= b0 + 1; b++) this.square(a, b);
    const first = new Map<string, Piece>();
    for (const r of [3, LIGHT_REACH]) for (const i of [-r, 0, r]) for (const j of [-r, 0, r]) for (const l of [-r, 0, r]) {
      const p = pieceOf([c[0] + i, c[1] + j, c[2] + l]), id = pid(p);
      if (r === 3 || this.slots.has(id)) first.set(id, p);
    }
    // nearest first: the block just struck should never wait on a far piece
    this.queue = new Map([...first, ...[...this.queue].filter(([id]) => !first.has(id))]);
    this.group.visible = true;
  }
  refresh() {
    this.reset();
    const seen = new Set<string>();
    for (const [k] of this.field.cells()) {
      const c = this.field.cellOf(k), id = c.map((v) => Math.floor(v / 2)).join();
      if (seen.has(id)) continue;
      seen.add(id);
      this.touch(c);
    }
    // two blocks share a square of touches; make sure the odd one out still hides its grass
    for (const [k] of this.field.cells()) { const [i, , l] = this.field.cellOf(k); this.square(Math.floor(i / 2), Math.floor(l / 2)); }
  }
  private square(a: number, b: number) {
    const key = a + "," + b;
    if (squareOpen(this.field, a, b)) this.open.set(key, [a, b]);
    else {
      this.open.delete(key);
      if (this.hidden.delete(key)) this.opts.hide(a, b, false);
    }
  }
  /** Hides terrain only where the skin that replaces it is built and near enough to be drawn. */
  private settle(far: (i: number, l: number) => boolean) {
    const waiting = new Set([...this.queue.values()].map(([i, , l]) => i + "," + l));
    for (const [key, [a, b]] of this.open) {
      const i = Math.floor(a * 2 / PIECE), l = Math.floor(b * 2 / PIECE), away = far(i, l);
      if (away ? this.hidden.delete(key) : !waiting.has(i + "," + l) && !this.hidden.has(key) && !!this.hidden.add(key)) this.opts.hide(a, b, !away);
    }
  }
  /** Drops everything drawn and gives the grass back. */
  reset() {
    for (const s of this.slots.values()) this.free(s);
    this.slots.clear();
    this.queue.clear();
    this.open.clear();
    this.hidden.clear();
    this.opts.hide(NaN, NaN, false);
    if (this.lumps) this.lumps.count = 0;
    this.lumpsStale = true;
    this.group.visible = false;
  }
  private free(s: Slot) {
    for (const m of [s.rock, s.lawn]) if (m) { m.removeFromParent(); m.geometry.dispose(); }
    s.rock = s.lawn = undefined;
  }

  private build(p: Piece) {
    const id = pid(p), slot = this.slots.get(id) ?? { changed: false };
    this.free(slot);
    const b = buildPiece(this.field, p, this.opts.lawnAt);
    slot.built = b;
    slot.changed = this.field.near((p[0] + 0.5) * PIECE, (p[2] + 0.5) * PIECE, PIECE / 2 + 2);
    this.slots.set(id, slot);
    const mesh = (g: { position: number[]; normal: number[]; color: number[]; index: number[] }, extra: [string, number[]], mat: THREE.Material) => {
      if (!g.index.length) return undefined;
      const geo = new THREE.BufferGeometry();
      for (const [name, list] of [["position", g.position], ["normal", g.normal], ["color", g.color], extra] as [string, number[]][])
        geo.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
      geo.setIndex(g.index);
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      m.name = "dug-" + id;
      this.group.add(m);
      return m;
    };
    slot.rock = mesh(b.rock, ["dig", b.rock.dig], this.rockMaterial);
    slot.lawn = mesh(b.lawn, ["splat", b.lawn.splat], this.opts.lawnMaterial);
    this.lumpsStale = true;
  }

  /** One frame's work: at most `most` pieces, plus the hollows around a player who is underground. */
  update(x: number, y: number, z: number, most = 2, reach = 96) {
    if (!this.field.size && !this.slots.size) return;
    const under = this.field.below(x, y, z);
    if (under && this.queue.size < 2) {
      const [a, b, c] = pieceOf([Math.floor(x), Math.floor(y), Math.floor(z)]);
      seek: for (const r of [0, 1]) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let l = -r; l <= r; l++) {
        const p: Piece = [a + i, b + j, c + l], id = pid(p);
        if (!this.slots.has(id) && !this.queue.has(id)) { this.queue.set(id, p); if (this.queue.size >= 2) break seek; }
      }
    }
    const start = performance.now();
    let done = 0;
    for (const [id, p] of this.queue) {
      if (done >= most) break;
      this.queue.delete(id);
      this.build(p);
      done++;
    }
    if (done) this.rebuildMs = performance.now() - start;
    const far = (i: number, l: number) => Math.hypot((i + 0.5) * PIECE - x, (l + 0.5) * PIECE - z) > reach;
    for (const [id, s] of this.slots) {
      const [i, , l] = id.split(",").map(Number), near = !far(i, l);
      if (s.rock) s.rock.visible = near && (under || s.changed);
      if (s.lawn) s.lawn.visible = near;
    }
    this.settle(far);
    if (this.lumpsStale && !this.queue.size) this.setLumps(x, y, z);
  }

  private setLumps(x: number, y: number, z: number) {
    this.lumpsStale = false;
    const all = [...this.slots.values()].flatMap((s) => s.built?.ore ?? []);
    if (!all.length) { if (this.lumps) this.lumps.count = 0; return; }
    if (!this.lumps) {
      const mat = new THREE.MeshLambertMaterial({ vertexColors: false });
      this.lumps = new THREE.InstancedMesh(this.opts.lump, mat, this.opts.maxLumps);
      this.lumps.name = "dug-ore";
      this.lumps.frustumCulled = false;
      this.group.add(this.lumps);
    }
    all.sort((a, b) => (a.x - x) ** 2 + (a.y - y) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2));
    const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), spin = new THREE.Quaternion(), col = new THREE.Color();
    const count = Math.min(all.length, this.opts.maxLumps);
    for (let k = 0; k < count; k++) {
      const e = all[k];
      n.set(e.nx, e.ny, e.nz);
      o.position.set(e.x, e.y, e.z);
      o.quaternion.setFromUnitVectors(up, n).multiply(spin.setFromAxisAngle(up, e.key * Math.PI * 2));
      o.scale.setScalar(0.85 + e.key * 0.4);
      o.updateMatrix();
      this.lumps.setMatrixAt(k, o.matrix);
      this.lumps.setColorAt(k, col.set(MATTER[e.matter].color).multiplyScalar(0.45 + 0.75 * e.light));
    }
    this.lumps.count = count;
    this.lumps.instanceMatrix.needsUpdate = true;
    if (this.lumps.instanceColor) this.lumps.instanceColor.needsUpdate = true;
  }
  dispose() {
    this.reset();
    this.lumps?.dispose();
    (this.lumps?.material as THREE.Material | undefined)?.dispose();
    this.rockMaterial.dispose();
  }
}
