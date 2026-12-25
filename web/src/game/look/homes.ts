import * as THREE from "three";
import { boxUV, merge, tint } from "../engine/kit.ts";
import { homePaneColor } from "../engine/home-windows.ts";
import { lowTier } from "../engine/lowTier.ts";
import { put, type Ctx, type Frame } from "../world/props.ts";

/**
 * How the houses of Hearthfen and Harrenvale are built: one carpenter's vocabulary for both, so a village cottage and a
 * town house differ by their size, their coat of limewash, how the frame is braced and what is stacked against the wall.
 * Every choice comes from a hash of the house's own place and seed, never from the world's random stream.
 *
 * Low builds the same house from plain boxes, in no more triangles than before.
 */
export type HomeSpec = {
  w: number;
  d: number;
  /** height of the walls above the plinth */
  h: number;
  plinth: number;
  pitch: number;
  over: number;
  roof: "thatch" | "shingle";
  /** how far up the ground floor is stone: 0 for a framed house, the whole wall for a stone one */
  stone: number;
  doorX: number;
  chimney: boolean;
  seed: number;
  windows: readonly (readonly [x: number, z: number, yaw: number])[];
  flowers?: boolean;
  /** one of a townful: the same house, with fewer cuts in its roof and less left lying about */
  plain?: boolean;
};
export type Home = { top: number; rise: number; ridge: number; chimney: THREE.Vector3 | null; panes: THREE.Vector3[] };

const WOOD = 0x4a3f34, IRON = 0x2e3034;
/** limewash: bone, cream, ochre, a breath of pink, ash. The plaster's own colour is multiplied by it */
const WASH = [0xffffff, 0xfff0d6, 0xf6dcb4, 0xf3dccd, 0xe4e0d8, 0xffe9c4];
const OAK = [0x4a3f34, 0x54432f, 0x3f3730, 0x5b4a3a];

const luck = (a: number, b: number, c = 0) => {
  const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A pane the shader leads into diamonds: marked by uv past 10 (engine/home-windows.ts). */
export function pane(w: number, h: number, d = 0.08) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 10);
  return g;
}

/**
 * One slope of a roof as a sheet with thickness, from ridge (z 0) down to the eave. The ridge has settled between its
 * gables, the slope bellies, the eave is cut by hand. `courses` lays it in overlapping steps instead of one skin.
 */
function slope(len: number, run: number, pitch: number, thick: number, courses: number, ragged: number, sag: number, seed: number, cut = 0.62) {
  const nx = Math.max(4, Math.round(len / cut)), pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const L = run / Math.cos(pitch), c = Math.cos(pitch), s = Math.sin(pitch);
  const at = (x: number, t: number, lift: number, jag: number): [number, number, number] => {
    const e = (2 * x) / len, drop = sag * (1 - e * e) * (1 - 0.75 * t) + sag * 0.55 * Math.sin(Math.PI * t);
    const l = t * L + jag, y = -l * s + lift * c - drop, z = l * c + lift * s;
    return [x, y, z];
  };
  const quad = (a: number[], b: number[], d: number[], e: number[], ua: number[], ub: number[], ud: number[], ue: number[], shade: number, foot = shade) => {
    const i = pos.length / 3;
    pos.push(...a, ...b, ...d, ...e);
    uv.push(...ua, ...ub, ...ud, ...ue);
    for (const k of [shade, shade, foot, foot]) col.push(k, k, k);
    idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
  };
  const rows = Math.max(1, courses), step = thick * (courses > 1 ? 0.45 : 0);
  for (let r = 0; r < rows; r++) {
    const t0 = r / rows, t1 = (r + 1) / rows + (r < rows - 1 ? 0.012 : 0);
    for (let i = 0; i < nx; i++) {
      const x0 = -len / 2 + (len * i) / nx, x1 = x0 + len / nx;
      const jag = (k: number, row: number) => (luck(k, row, seed) - 0.5) * ragged * (row === rows - 1 ? 1 : 0.4);
      const wob = (k: number, row: number) => (luck(k, row + 40, seed) - 0.5) * thick * 0.18;
      const j0 = jag(i, r), j1 = jag(i + 1, r);
      // the head of a course tucks under the one above; its foot stands proud
      const a = at(x0, t0, thick - step + wob(i, r), r ? jag(i, r - 1) * 0 : 0), b = at(x1, t0, thick - step + wob(i + 1, r), 0);
      const d = at(x0, t1, thick + wob(i, r + 1), j0), e = at(x1, t1, thick + wob(i + 1, r + 1), j1);
      const tone = 0.86 + 0.24 * luck(i, r, seed + 5);
      const v = (t: number) => (1 - t) * (L / 2);
      quad(a, b, d, e, [x0 / 2, v(t0)], [x1 / 2, v(t0)], [x0 / 2, v(t1)], [x1 / 2, v(t1)], tone);
      // the cut edge below it
      const last = r === rows - 1, h = last ? thick : step + thick * 0.18;
      const f0 = at(x0, t1, thick - h, j0 - (last ? thick * 0.35 : 0)), f1 = at(x1, t1, thick - h, j1 - (last ? thick * 0.35 : 0));
      quad(d, e, f0, f1, [x0 / 2, v(t1)], [x1 / 2, v(t1)], [x0 / 2, v(t1) - h / 2], [x1 / 2, v(t1) - h / 2], tone * 0.8, tone * 0.5);
    }
    // the two gable ends
    for (const side of [-1, 1]) {
      const x = (side * len) / 2, k = side < 0 ? 0 : nx, j = (luck(k, r, seed) - 0.5) * ragged * (r === rows - 1 ? 1 : 0.4);
      const a = at(x, t0, thick - step, 0), b = at(x, t1, thick, j), d = at(x, t0, 0, 0), e = at(x, t1, 0, j - (r === rows - 1 ? thick * 0.35 : 0));
      const q = [[t0 * L / 2, 0], [t1 * L / 2, 0], [t0 * L / 2, thick / 2], [t1 * L / 2, thick / 2]];
      if (side > 0) quad(b, a, e, d, q[1], q[0], q[3], q[2], 0.72, 0.5);
      else quad(a, b, d, e, q[0], q[1], q[2], q[3], 0.72, 0.5);
    }
  }
  // the underside, seen from the street under a deep eave
  const u = [at(-len / 2, 0, 0, 0), at(len / 2, 0, 0, 0), at(-len / 2, 1, 0, -thick * 0.35), at(len / 2, 1, 0, -thick * 0.35)];
  quad(u[1], u[0], u[3], u[2], [len / 2, 0], [0, 0], [len / 2, L / 2], [0, L / 2], 0.4);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const shaded = (g: THREE.BufferGeometry, color: THREE.ColorRepresentation) => {
  const c = new THREE.Color(color), a = g.getAttribute("color");
  for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * c.r, a.getY(i) * c.g, a.getZ(i) * c.b);
  return g;
};

/** Both slopes and what caps the ridge. The same planes and overhang as the plain slabs: chimneys and gables still meet it. */
export function roof(ctx: Ctx, f: Frame, w: number, d: number, top: number, pitch: number, over: number, kind: "thatch" | "shingle", seed: number, z = 0, plain = false) {
  const rise = (d / 2) * Math.tan(pitch), ridge = top + rise, run = d / 2 + over, len = w + over * 2, straw = kind === "thatch";
  const thick = straw ? 0.42 : 0.16;
  const tone = new THREE.Color(straw ? 0xf0e4cc : 0xffffff).multiplyScalar(0.86 + 0.24 * luck(seed, 3));
  if (!straw && luck(seed, 4) > 0.6) tone.multiply(C1.set(0xe8d4c0));
  if (lowTier()) {
    const L = run / Math.cos(pitch);
    for (const s of [1, -1]) put(ctx, kind, boxUV(len, thick, L, 2, 2), f, 0, ridge - (run * Math.tan(pitch)) / 2 + Math.cos(pitch) * thick * 0.5, z + s * (run / 2) + s * Math.sin(pitch) * thick * 0.5, s * pitch, 0, 0, tone);
    put(ctx, kind, new THREE.CylinderGeometry(thick * 0.8, thick * 0.8, len, 6), f, 0, ridge + thick * 0.45, z, 0, 0, Math.PI / 2, straw ? 0xc8b48c : 0xbbbbbb);
    return { rise, ridge };
  }
  const sag = Math.min(0.17, len * 0.013) * (0.6 + 0.8 * luck(seed, 9));
  const rows = straw ? 3 : Math.max(plain ? 4 : 5, Math.round(run / Math.cos(pitch) / (plain ? 0.8 : 0.52)));
  for (const s of [1, -1]) {
    const g = shaded(slope(len, run, pitch, thick, rows, straw ? 0.2 : 0.09, sag, seed + s * 7, plain ? 0.95 : 0.62), tone);
    put(ctx, kind, g, f, 0, ridge, z, 0, s > 0 ? 0 : Math.PI, 0);
  }
  if (straw) {
    // a block of straw folded over the ridge, its skirt cut in points and pinned with hazel
    const n = Math.max(6, Math.round(len / 0.55)), pos: number[] = [], uv: number[] = [], idx: number[] = [], col: number[] = [];
    const c = Math.cos(pitch), sn = Math.sin(pitch);
    for (let i = 0; i <= n * 2; i++) {
      const x = -len / 2 - 0.04 + ((len + 0.08) * i) / (n * 2), e = (2 * x) / len, drop = sag * (1 - e * e), skirt = (i % 2 ? 0.86 : 0.58) + 0.08 * luck(i, seed);
      const up = thick + 0.1;
      for (const [l, lift] of [[skirt, up - 0.02], [0.05, up + 0.05], [0.05, up + 0.05], [skirt, up - 0.02]] as const) {
        const side = pos.length % 12 < 6 ? -1 : 1;
        pos.push(x, -l * sn + lift * c - drop, side * (l * c + lift * sn));
        uv.push(x / 2, (1 - l) / 2);
        const k = l > 0.1 ? 0.62 : 0.95;
        col.push(k, k * 0.95, k * 0.84);
      }
      if (i) for (let k = 0; k < 3; k++) {
        const q = (i - 1) * 4 + k;
        idx.push(q, q + 1, q + 4, q + 4, q + 1, q + 5);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    put(ctx, kind, shaded(g, tone), f, 0, ridge, z);
  } else {
    // ridge boards, each settled on its own
    const n = Math.max(3, Math.round(len / (plain ? 1.5 : 0.9)));
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + (len * (i + 0.5)) / n, e = (2 * x) / len, y = ridge + thick * 0.72 - sag * (1 - e * e);
      for (const s of [1, -1]) put(ctx, kind, boxUV(len / n + 0.02, 0.07, 0.34, 2, 2), f, x, y - 0.05, z + s * 0.12, s * pitch, (luck(i, seed, s) - 0.5) * 0.05, 0, 0xa89c90);
    }
  }
  return { rise, ridge };
}
const C1 = new THREE.Color(), BARK = new THREE.Color();

/** The triangle of wall at a roof's end. */
function gableWall(d: number, rise: number, foot: number, thick = 0.2) {
  const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2), uv = g.getAttribute("uv"), p = g.getAttribute("position");
  // carry on up from the wall below: its damp stays at the wall's own foot
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 4, (p.getY(i) + foot) / 3);
  return g.rotateY(Math.PI / 2);
}

/** A face of the house to frame: how far across, how deep, which way it looks. */
type Face = { span: number; out: number; yaw: number; z: number };

export function buildHome(ctx: Ctx, f: Frame, o: HomeSpec): Home {
  const fine = !lowTier(), { w, d, h: H, plinth, seed } = o, top = plinth + H;
  const rnd = (k: number) => luck(seed + f.x * 0.37, f.z * 0.53, k);
  const wash = WASH[Math.floor(rnd(1) * WASH.length)], oak = fine ? OAK[Math.floor(rnd(2) * OAK.length)] : WOOD;
  const timber = (bw: number, bh: number, bd: number, x: number, y: number, z: number, yaw = 0, roll = 0, rx = 0) =>
    put(ctx, "timber", new THREE.BoxGeometry(bw, bh, bd), f, x, y, z, rx, yaw, roll, oak);
  const framed = o.stone < H;
  /** tall town houses push the upper floor out over the street */
  const jut = fine && framed && !o.stone && H >= 3.6 ? 0.34 : 0, floor2 = 2.35;
  const D = d + jut, cz = jut / 2;

  // ---- walls
  put(ctx, "stone", boxUV(w + 0.4, 1, d + 0.4, 2, 2), f, 0, plinth - 0.5, 0, 0, 0, 0, 0xd5c7ae);
  if (o.stone) put(ctx, "stone", boxUV(w, o.stone, d, 2, 2), f, 0, plinth + o.stone / 2, 0, 0, 0, 0, framed ? 0xffffff : 0xd5c7ae);
  const upper = (y0: number, y1: number, depth: number, z: number) => {
    const g = boxUV(w - (o.stone ? 0.02 : 0), y1 - y0, depth - (o.stone ? 0.02 : 0), 4, 3), uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) + y0 / 3);
    put(ctx, "plaster", g, f, 0, plinth + (y0 + y1) / 2, z, 0, 0, 0, wash);
  };
  if (framed) {
    if (jut) {
      upper(0, floor2, d, 0);
      upper(floor2, H, D, cz);
      for (let i = 0, n = Math.round(w / 0.6); i <= n; i++) timber(0.13, 0.17, 0.62, -w / 2 + 0.07 + ((w - 0.14) * i) / n, plinth + floor2 - 0.02, d / 2 + 0.12);
    } else upper(o.stone, H, d, 0);
  }

  // ---- roof
  const { rise, ridge } = roof(ctx, f, w, D, top, o.pitch, o.over, o.roof, seed, cz, o.plain);
  for (const s of [1, -1]) {
    put(ctx, "plaster", gableWall(D, rise, H), f, s * (w / 2 - 0.1), top, cz, 0, 0, 0, wash);
    const l = Math.hypot(D / 2, rise);
    // bargeboards out under the thatch, the frame of the gable itself against the wall
    if (fine) for (const e of [1, -1]) {
      const run = D / 2 + o.over, bl = run / Math.cos(o.pitch) - 0.06;
      timber(0.07, 0.24, bl, s * (w / 2 + o.over - 0.06), ridge - (run * Math.tan(o.pitch)) / 2 - 0.13, cz + e * (run / 2), 0, 0, e * o.pitch);
      timber(0.16, 0.15, l, s * (w / 2 + 0.02), top + rise / 2 - 0.08, cz + (e * D) / 4, 0, 0, e * o.pitch);
    } else for (const e of [1, -1]) timber(0.18, 0.18, l + 0.1, s * (w / 2 + 0.02), top + rise / 2, cz + (e * D) / 4, 0, 0, e * o.pitch);
    timber(0.16, rise - 0.1, 0.17, s * (w / 2 + 0.03), top + rise / 2 - 0.05, cz);
    if (fine) {
      const y = rise * 0.42, half = (D / 2) * (1 - 0.42);
      timber(0.15, 0.14, half * 2, s * (w / 2 + 0.03), top + y, cz);
      for (const e of [1, -1]) timber(0.13, rise * 0.4, 0.12, s * (w / 2 + 0.03), top + rise * 0.21, cz + e * D * 0.2);
      // a loft window, or the hatch the straw goes in by
      if (rnd(20 + s) > 0.45) {
        put(ctx, "planksDark", boxUV(0.07, 0.5, 0.42, 2, 2), f, s * (w / 2 + 0.05), top + y + 0.36, cz + 0.27);
        timber(0.12, 0.07, 0.56, s * (w / 2 + 0.06), top + y + 0.64, cz + 0.27);
      }
    }
  }
  if (fine) {
    // rafter feet under the eaves
    const n = Math.round(w / 0.75), run = D / 2 + o.over, y = top - (o.over * 0.62) * Math.tan(o.pitch) - 0.1;
    for (const s of o.plain ? [1] : [1, -1]) for (let i = 0; i <= n; i++) timber(0.09, 0.12, o.over * 1.25, -w / 2 + (w * i) / n, y, cz + s * (run - o.over * 0.62), 0, 0, s * o.pitch);
  }

  // ---- the frame
  const faces: Face[] = [
    { span: w, out: d / 2, yaw: 0, z: 0 }, { span: w, out: d / 2, yaw: Math.PI, z: 0 },
    { span: d, out: w / 2, yaw: Math.PI / 2, z: 0 }, { span: d, out: w / 2, yaw: -Math.PI / 2, z: 0 },
  ];
  /** a timber on a face: u across it, y up it, rolled in its plane */
  const on = (a: Face, len: number, wide: number, u: number, y: number, roll = 0, proud = 0.065) => {
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw), out = a.out + proud - 0.08;
    const g = new THREE.BoxGeometry(len, wide, 0.16);
    g.setIndex([...g.index!.array].slice(0, 30)); // its back is against the wall
    put(ctx, "timber", g, f, u * c + out * s, plinth + y, a.z - u * s + out * c, 0, a.yaw, roll, oak);
  };
  const post = 0.22;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    if (o.stone && framed) timber(post, H - o.stone + 0.1, post, (sx * w) / 2, plinth + (H + o.stone) / 2, sz * (d / 2));
    else if (jut && sz > 0) {
      timber(post, floor2, post, (sx * w) / 2, plinth + floor2 / 2, d / 2);
      timber(post, H - floor2, post, (sx * w) / 2, plinth + (H + floor2) / 2, d / 2 + jut);
      timber(0.15, 0.7, 0.15, (sx * w) / 2, plinth + floor2 - 0.32, d / 2 + 0.2, 0, 0, 0.75);
    } else if (framed) timber(post, H + 0.1, post, (sx * w) / 2, plinth + H / 2, (sz * d) / 2);
    else if (fine) for (let k = 0; k < 6; k++) put(ctx, "stone", boxUV(k % 2 ? 0.62 : 0.42, H / 6 - 0.015, k % 2 ? 0.42 : 0.62, 2, 2), f, (sx * (w - (k % 2 ? 0.5 : 0.3))) / 2, plinth + (H * (k + 0.5)) / 6, (sz * (d - (k % 2 ? 0.3 : 0.5))) / 2, 0, 0, 0, 0xe8dcc4); // quoins
  }
  const style = Math.floor(rnd(5) * 3);
  (fine ? faces : faces.slice(0, 2)).forEach((a, k) => {
    const front = a.yaw === 0, bays = Math.max(2, Math.round(a.span / (fine ? 1.25 : 2)));
    const holes = o.windows.filter(([, , yaw]) => Math.abs(Math.sin((yaw - a.yaw) / 2)) < 0.01).map(([x, z, yaw]) => (yaw === 0 ? x : yaw === Math.PI ? -x : -z * Math.sign(Math.sin(yaw))));
    const face2: Face = { ...a, out: a.out + (front ? jut : 0) };
    on(face2, a.span + 0.2, 0.22, 0, H - 0.02);
    if (!framed || (!fine && o.stone)) return;
    const low = o.stone, mid = low ? low + 0.08 : H * (H > 3.4 ? 0.36 : 0.42);
    if (!low && fine) { // the sill the frame stands on, broken by the door
      if (front) for (const s of [-1, 1]) { const edge = o.doorX + s * 0.66, end = (s * a.span) / 2, l = Math.abs(end - edge); if (l > 0.2) on(a, l, 0.2, (edge + end) / 2, 0.1); }
      else on(a, a.span + 0.1, 0.2, 0, 0.1);
    }
    if (front && !low) for (const s of [-1, 1]) { const edge = o.doorX + s * 0.6, end = (s * a.span) / 2, l = Math.abs(end - edge); if (l > 0.2) on(a, l, 0.14, (edge + end) / 2, mid); }
    else on(a, a.span, 0.15, 0, mid);
    if (jut && !front) on(a, a.span, 0.18, 0, floor2);
    const lift = jut ? floor2 : H;
    for (let i = 1; i < bays; i++) {
      const u = -a.span / 2 + (a.span * i) / bays + (fine ? (luck(i, seed, k) - 0.5) * 0.12 : 0);
      const door = front && Math.abs(u - o.doorX) < 0.72, hole = holes.some((x) => Math.abs(x - u) < 0.56);
      const wide = 0.13 + (fine ? 0.05 * luck(i, k, seed) : 0), lean = fine ? (luck(k, i, seed + 2) - 0.5) * 0.035 : 0;
      if (!hole && !door) on(a, lift - mid, wide, u, (lift + mid) / 2, Math.PI / 2 + lean);
      if (fine && !low && !door) on(a, mid - 0.18, wide, u, mid / 2 + 0.08, Math.PI / 2 - lean);
      if (jut) on(face2, H - floor2 - 0.2, wide, u, (H + floor2) / 2, Math.PI / 2 + lean);
    }
    // braces: long corner struts, crossed panels or an ale-wife, by the house
    for (const s of [-1, 1]) {
      const at = s * (a.span / 2 - 0.55), wide = fine ? 0.13 : 0.11;
      if (!holes.some((x) => Math.abs(x - at) < 0.62) || !fine) on(a, Math.min(1.25, (lift - mid) * 0.95), wide, at, lift - Math.min(0.5, (lift - mid) * 0.45), -s * 0.86);
      if (fine && !low && style && !(front && Math.abs(at - o.doorX) < 1.1)) {
        on(a, Math.hypot(0.95, mid - 0.3), 0.11, at, mid / 2 + 0.06, s * Math.atan2(mid - 0.3, 0.95));
        if (style === 2) on(a, Math.hypot(0.95, mid - 0.3), 0.11, at, mid / 2 + 0.06, -s * Math.atan2(mid - 0.3, 0.95), 0.05);
      }
      if (jut) on(face2, 1.3, 0.12, s * (a.span / 2 - 0.5), (H + floor2) / 2, s * 0.95);
    }
  });

  // ---- openings
  const panes: THREE.Vector3[] = [], glass = homePaneColor(seed);
  const window = (x: number, y: number, z: number, yaw: number, shutters: boolean, box: boolean, pw = 0.72, ph = 0.64) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (u: number, v: number, out: number): [number, number, number] => [x + u * c + out * s, y + v, z - u * s + out * c];
    put(ctx, "window", pane(pw, ph, 0.06), f, ...at(0, 0, 0), 0, yaw, 0, glass, false);
    if (!fine) {
      put(ctx, "timber", new THREE.BoxGeometry(0.94, 0.1, 0.18), f, ...at(0, -0.37, 0), 0, yaw, 0, oak);
      put(ctx, "timber", new THREE.BoxGeometry(0.07, ph, 0.12), f, ...at(0, 0, 0), 0, yaw, 0, oak);
    } else {
      // the frame stands well out from the glass, so the light finds a sill and a shaded head
      const t = (len: number, wide: number, deep: number, u: number, v: number, out: number, roll = 0) => put(ctx, "timber", new THREE.BoxGeometry(len, wide, deep), f, ...at(u, v, out), 0, yaw, roll, oak);
      t(pw + 0.4, 0.09, 0.3, 0, -ph / 2 - 0.05, 0.08);
      t(pw + 0.32, 0.13, 0.22, 0, ph / 2 + 0.065, 0.06);
      for (const e of [-1, 1]) t(0.1, ph + 0.04, 0.2, e * (pw / 2 + 0.05), 0, 0.05);
      t(0.045, ph, 0.07, 0, 0, 0.035);
    }
    if (shutters) for (const e of [-1, 1]) {
      const open = fine ? 0.18 + 0.5 * luck(x + e, z, seed) : 0.25;
      put(ctx, "planks", boxUV(pw / 2 + 0.02, ph + 0.06, 0.045, 2, 2), f, ...at(e * (pw / 2 + 0.12 + (pw / 4) * Math.cos(open)), 0, 0.09 + (pw / 4) * Math.sin(open)), 0, yaw - e * open, 0, SHUTTER[Math.floor(rnd(8) * SHUTTER.length)]);
    }
    if (box) {
      put(ctx, "planksDark", boxUV(0.86, 0.17, 0.2, 2, 2), f, ...at(0, -ph / 2 - 0.17, 0.2), 0, yaw, 0);
      if (!fine) return;
      for (let i = 0; i < (o.plain ? 6 : 9); i++) {
        const u = -0.36 + i * (o.plain ? 0.144 : 0.09), r = 0.06 + 0.03 * luck(i, x, 3);
        put(ctx, "flat", new THREE.IcosahedronGeometry(r, 0).scale(1, 0.8 + luck(i, z), 1), f, ...at(u, -ph / 2 - 0.05 + 0.03 * luck(i, x), 0.18 + 0.08 * luck(i, 7)), i, i, 0, i % 3 ? 0x4f6a35 : BLOOM[Math.floor(luck(i, x, seed) * BLOOM.length)], false);
      }
    }
  };
  for (const [x, z, yaw] of o.windows) {
    window(x, plinth + 1.55, z, yaw, true, !!o.flowers && yaw === 0);
    panes.push(f.at(x, plinth + 1.55, z));
  }
  if (fine && H >= 3.6 && framed) for (const s of [-1, 1]) {
    const y = plinth + (o.stone ? H - 0.75 : (H + floor2) / 2 + 0.02), x = s * w * 0.24, z = d / 2 + (o.stone ? 0 : jut) + 0.03;
    window(x, y, z, 0, rnd(12) > 0.5, false, 0.6, 0.56);
    panes.push(f.at(x, y, z));
  }

  // the door: boards, a frame that stands out, long strap hinges and a ring
  const dx = o.doorX, dz = d / 2 + 0.04;
  put(ctx, "planksDark", boxUV(1.05, 1.95, 0.12, 2, 2), f, dx, plinth + 0.98, dz);
  if (fine) {
    for (const s of [-1, 1]) timber(0.17, 2.05, 0.26, dx + s * 0.61, plinth + 1.02, dz + 0.05);
    timber(1.5, 0.2, 0.3, dx, plinth + 2.1, dz + 0.06);
    for (const s of [-1, 1]) timber(0.5, 0.14, 0.2, dx + s * 0.35, plinth + 1.93, dz + 0.05, 0, -s * 0.36); // a shallow arch
    for (const y of [0.42, 1.5]) {
      put(ctx, "metal", new THREE.BoxGeometry(0.82, 0.075, 0.03), f, dx - 0.1, plinth + y, dz + 0.075, 0, 0, 0, IRON, false);
      put(ctx, "metal", new THREE.BoxGeometry(0.16, 0.16, 0.03), f, dx + 0.3, plinth + y, dz + 0.074, 0, 0, Math.PI / 4, IRON, false);
    }
    for (let i = 0; i < 8; i++) put(ctx, "metal", new THREE.ConeGeometry(0.024, 0.03, 4), f, dx - 0.39 + (i % 4) * 0.26, plinth + (i < 4 ? 0.8 : 1.16), dz + 0.075, Math.PI / 2, 0, 0, IRON, false);
    put(ctx, "metal", new THREE.TorusGeometry(0.075, 0.014, 4, 10), f, dx + 0.36, plinth + 0.98, dz + 0.1, 0.2, 0, 0, 0xb87333, false);
    put(ctx, "stone", boxUV(1.5, 0.2, 0.62, 2, 2), f, dx, plinth - 0.06, dz + 0.36, 0, 0.03, 0.01, 0xd8ccb8);
    put(ctx, "stone", boxUV(1.75, 0.22, 0.5, 2, 2), f, dx + 0.04, plinth - 0.27, dz + 0.78, 0.02, -0.05, 0, 0xc8bca8);
    if (rnd(7) > 0.5 && !jut) {
      // a little pent roof over the step
      for (const s of [-1, 1]) timber(0.09, 0.7, 0.09, dx + s * 0.72, plinth + 2.12, dz + 0.32, 0, 0, 0.85);
      put(ctx, o.roof, shaded(slope(1.9, 0.62, 0.62, o.roof === "thatch" ? 0.16 : 0.08, 2, 0.06, 0.02, seed + 3), 0xffffff), f, dx, plinth + 2.72, d / 2 - 0.02);
    }
  } else {
    timber(1.34, 0.18, 0.2, dx, plinth + 2, dz + 0.02);
    for (const y of [0.45, 1.5]) put(ctx, "metal", new THREE.BoxGeometry(0.6, 0.07, 0.03), f, dx - 0.2, plinth + y, dz + 0.075, 0, 0, 0, IRON, false);
    put(ctx, "stone", boxUV(1.6, 0.18, 0.7, 2, 2), f, dx, plinth - 0.05, dz + 0.4);
  }

  // ---- chimney
  let mouth: THREE.Vector3 | null = null;
  if (o.chimney) {
    const x = w / 2 - 0.9, z = -d * 0.18, ch = rise + 1.6, y1 = top + ch - 0.4;
    put(ctx, "stone", boxUV(0.76, ch, 0.76, 2, 2), f, x, top + ch / 2 - 0.4, z);
    put(ctx, "stone", boxUV(0.92, 0.15, 0.92, 2, 2), f, x, y1 + 0.05, z, 0, 0, 0, 0xd8ccb8);
    if (fine) {
      put(ctx, "stone", boxUV(0.86, 0.12, 0.86, 2, 2), f, x, y1 - 0.42, z, 0, 0.02, 0, 0xc8bca8);
      put(ctx, "stone", boxUV(1.02, 0.5, 1.02, 2, 2), f, x, top + rise * 0.6, z, 0, 0, 0, 0xc8bca8);
      for (const s of [-1, 1]) put(ctx, "stone", new THREE.CylinderGeometry(0.13, 0.17, 0.4 + 0.12 * luck(s, seed), 8, 1, true), f, x + s * 0.19, y1 + 0.3, z, 0.03 * s, 0, 0.04, 0xc08a68);
    }
    mouth = f.at(x, top + ch - 0.2, z);
  }

  if (fine) {
    if (w >= 5.4 && H < 3.6 && rnd(14) > 0.42) dormer(ctx, f, o, top, rise, oak, wash, glass, panes, rnd(15));
    dress(ctx, f, o, oak, rnd);
  }
  return { top, rise, ridge, chimney: mouth, panes };
}
const SHUTTER = [0xc0b0a0, 0x9ab0a0, 0xc09a80, 0xa8a8b4, 0xd0c4a4];
const BLOOM = [0xd8584a, 0xe8c04a, 0xe6dccc, 0xb86ad0];

/** A window with its own small roof, let into the front slope. */
function dormer(ctx: Ctx, f: Frame, o: HomeSpec, top: number, rise: number, oak: number, wash: number, glass: THREE.Color, panes: THREE.Vector3[], k: number) {
  const x = o.doorX > 0.4 ? -o.w * 0.2 : o.doorX < -0.4 ? o.w * 0.2 : (k > 0.5 ? 1 : -1) * o.w * 0.17;
  const wide = 1.15, tall = 0.95, z = o.d * 0.36, y = top + (o.d / 2 - z) * Math.tan(o.pitch) + 0.25; // where the front stands on the slope
  put(ctx, "plaster", boxUV(wide, tall + 0.5, 1.5, 4, 3), f, x, y + tall / 2 - 0.25, z - 0.75, 0, 0, 0, wash);
  const up = 0.5, s = new THREE.Shape([new THREE.Vector2(-wide / 2, 0), new THREE.Vector2(wide / 2, 0), new THREE.Vector2(0, up)]), g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false });
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 3 + 1);
  put(ctx, "plaster", g, f, x, y + tall, z - 0.1, 0, 0, 0, wash);
  const t = (len: number, w: number, deep: number, lx: number, ly: number, lz: number, roll = 0) => put(ctx, "timber", new THREE.BoxGeometry(len, w, deep), f, x + lx, y + ly, z + lz, 0, 0, roll, oak);
  for (const e of [-1, 1]) {
    t(0.13, tall + 0.1, 0.13, e * (wide / 2 - 0.04), tall / 2, 0.02);
    const l = Math.hypot(wide / 2 + 0.16, up + 0.14), a = Math.atan2(up, wide / 2);
    t(l, 0.12, 0.08, e * (wide / 4 + 0.05), tall + up / 2 - 0.02, 0.16, -e * a);
    put(ctx, o.roof, boxUV(l + 0.06, o.roof === "thatch" ? 0.2 : 0.09, 2.1, 2, 2).rotateY(0), f, x + e * (wide / 4 + 0.05), y + tall + up / 2 + (o.roof === "thatch" ? 0.12 : 0.07), z - 0.85, 0, 0, -e * a, o.roof === "thatch" ? 0xf0e4cc : 0xe0d8d0);
  }
  t(wide + 0.1, 0.12, 0.16, 0, tall, 0.03);
  t(wide + 0.1, 0.12, 0.2, 0, 0.1, 0.04);
  put(ctx, "window", pane(0.66, 0.6, 0.06), f, x, y + 0.54, z + 0.02, 0, 0, 0, glass, false);
  t(0.045, 0.6, 0.07, 0, 0.54, 0.055);
  panes.push(f.at(x, y + 0.54, z + 0.05));
}

/** What people have left against their walls. Nothing here stands further out than the house's own collider. */
function dress(ctx: Ctx, f: Frame, o: HomeSpec, oak: number, rnd: (k: number) => number) {
  const { w, d, plinth, seed, plain } = o;
  // footing stones, half sunk
  const round = 2 * (w + d), n = Math.round(round / (plain ? 2.6 : 1.5));
  for (let i = 0; i < n; i++) {
    let u = ((i + 0.7 * luck(i, seed)) / n) * round, x: number, z: number;
    const px = w / 2 + 0.24, pz = d / 2 + 0.24;
    if (u < w) [x, z] = [u - w / 2, pz]; else if ((u -= w) < d) [x, z] = [px, u - d / 2]; else if ((u -= d) < w) [x, z] = [u - w / 2, -pz]; else [x, z] = [-px, u - w - d / 2];
    if (z > d / 2 && Math.abs(x - o.doorX) < 1.1) continue;
    const s = 0.13 + 0.15 * luck(i, seed, 2), p = f.at(x, 0, z);
    put(ctx, "stone", new THREE.IcosahedronGeometry(s, 0).scale(1.3, 0.75, 1), f, x, ctx.h(p.x, p.z) - f.y + 0.03, z, 0, i * 1.3, 0.2, 0xb8ae98);
  }
  const side = rnd(30) > 0.5 ? 1 : -1, open = o.windows.some(([x]) => Math.sign(x) === side && Math.abs(x) > w / 2);
  const gy = (x: number, z: number) => { const p = f.at(x, 0, z); return ctx.h(p.x, p.z) - f.y; };
  if (rnd(31) > (plain ? 0.72 : 0.45)) {
    // the winter's logs, cut ends out
    const rows = plain ? 4 : 5, r = plain ? 0.115 : 0.095, z0 = open ? -d / 2 + 0.35 : -0.9, long = open ? 5 : plain ? 6 : 9, x = side * (w / 2 + 0.36), y0 = Math.max(gy(x, z0), gy(x, z0 + long * r * 2));
    for (let a = 0; a < rows; a++) for (let b = 0; b < long - (a === rows - 1 ? 2 + Math.floor(3 * rnd(33)) : 0); b++) {
      const s = r * (0.8 + 0.35 * luck(a, b, seed)), l = 0.34 + 0.08 * luck(b, a), v = 0.85 + 0.3 * luck(a, b, 4);
      const g = merge([tint(new THREE.CylinderGeometry(s, s, l, 6, 1, true), BARK.setRGB(0.09 * v, 0.065 * v, 0.045 * v)), tint(new THREE.CircleGeometry(s, 6).rotateX((-side * Math.PI) / 2).translate(0, (side * l) / 2, 0), BARK.setRGB(0.42 * v, 0.27 * v, 0.13 * v))]);
      put(ctx, "flat", g, f, x, y0 + 0.1 + a * r * 1.72, z0 + b * r * 2 + (a % 2) * r, 0, 0, -Math.PI / 2);
    }
  } else if (rnd(32) > 0.4) {
    // a ladder on its side under the eave, pegs to hang it by
    const x = side * (w / 2 + 0.16), y = plinth + o.h * 0.72;
    for (const v of [0, 0.34]) put(ctx, "timber", new THREE.BoxGeometry(0.06, 0.07, 2.4), f, x, y + v, 0, 0, 0, 0, 0x7a5e40);
    for (let i = 0; i < 7; i++) put(ctx, "timber", new THREE.BoxGeometry(0.04, 0.34, 0.045), f, x, y + 0.17, -1.05 + i * 0.35, 0, 0, 0, 0x7a5e40);
  }
  // herbs and onions hung to dry by the door
  const hx = o.doorX + (rnd(34) > 0.5 ? 0.95 : -0.95);
  if (!o.windows.some(([x, z]) => z > 0 && Math.abs(x - hx) < 0.75)) for (let i = 0; i < 3; i++)
    put(ctx, "flat", new THREE.ConeGeometry(0.07, 0.3, 5), f, hx - 0.18 + i * 0.18, plinth + 1.75 - 0.05 * (i % 2), d / 2 + 0.12, 0, i, 0, [0x6a7a3a, 0x8a6a3a, 0x7a5a6a][Math.floor(3 * luck(i, seed))], false);
  if (rnd(35) > 0.62) ivy(ctx, f, -side * (w / 2 + 0.05), d, plinth + o.h * (0.7 + 0.4 * rnd(36)), seed, -side, plain ? 110 : 260);
}

/** Ivy up a side wall: folded leaves crowding along a few climbing stems, dark within and bright at the tips. */
function ivy(ctx: Ctx, f: Frame, x: number, d: number, tall: number, seed: number, side: number, leaves: number) {
  const big = leaves < 200 ? 1.45 : 1, pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], root = (luck(seed, 50) - 0.5) * d * 0.5;
  for (let i = 0; i < leaves; i++) {
    const t = Math.pow(luck(i, seed, 51), 0.8), stem = Math.floor(luck(i, seed, 52) * 5) - 2;
    const z = Math.max(-d / 2, Math.min(d / 2, root + stem * 0.42 * (0.3 + t) + Math.sin(t * 7 + stem) * 0.22 + (luck(i, seed, 53) - 0.5) * 0.5 * (1.15 - t)));
    const y = t * tall * (0.75 + 0.25 * luck(stem, seed, 54)), s = (0.07 + 0.06 * luck(i, seed, 55)) * big, out = 0.02 + 0.13 * luck(i, seed, 56), a = (luck(i, seed, 57) - 0.5) * 1.6;
    const k = pos.length / 3, dy = -s * Math.cos(a), dz = s * Math.sin(a), px = x + side * out;
    // stem end, two shoulders dropped back, tip hanging out from the wall
    for (const [u, v, o2] of [[0, 0, 0], [0.62, 0.55, -0.02], [-0.62, 0.55, -0.02], [0, 1.25, 0.05]] as const) {
      pos.push(px + side * o2, y + dy * v + dz * u, z + dz * v * -1 - dy * u);
      nor.push(side * 0.8, 0.5, u * 0.3);
      uv.push(0, 0);
      const g = (0.35 + 0.65 * (out / 0.15)) * (0.75 + 0.5 * luck(i, 58, seed)), red = luck(i, 59, seed) > 0.86 ? 1 : 0;
      col.push(g * (0.05 + 0.17 * red), g * (0.105 - 0.04 * red), g * 0.025);
    }
    idx.push(k, k + 1, k + 3, k, k + 3, k + 2, k, k + 3, k + 1, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a, n] of [["position", pos, 3], ["normal", nor, 3], ["uv", uv, 2], ["color", col, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(idx);
  put(ctx, "flat", g, f, 0, 0, 0, 0, 0, 0, 0xffffff, false);
}
