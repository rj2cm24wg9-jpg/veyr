// Bakes Hearthfen's hens and yard cat for src/game/engine/yardAnimals.ts.
//   node scripts/yard-animals/bake.mjs            (from web/; needs Blender: $BLENDER or ~/workspace/tools/blender/blender)
// Source: the vendored procedural-animals library (MIT, src/game/vendor/procedural-animals). The library's own animals
// are ~12,000 triangles and several draws each. Here one is posed and played offline, Blender wraps it in one low-poly
// skin, and that skin is carried through every captured frame, so the game draws all hens in one call.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { createAnimal } from "../../src/game/vendor/procedural-animals/src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "../../src/game/assets");
const BLENDER = process.env.BLENDER || join(homedir(), "workspace/tools/blender/blender");
const tmp = mkdtempSync(join(tmpdir(), "yard-"));
const FPS = 60;

/** The library's dual-quaternion skinning (core/render/dqs.js) on the CPU, in the animal's own frame. */
function skin(a) {
  const { pos, skinIndex: SI, skinWeight: SW } = a.data;
  const sk = a.render.skeleton, B = sk.bones.length;
  const R = [], T = [], A = [], b = [];
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const bp = new THREE.Vector3(), bq = new THREE.Quaternion(), bs = new THREE.Vector3();
  for (let i = 0; i < B; i++) {
    sk.bones[i].matrixWorld.decompose(p, q, s);
    sk.bind[i].decompose(bp, bq, bs);
    const rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(bq));
    const m = rot.clone().multiply(new THREE.Matrix3().set(s.x, 0, 0, 0, s.y, 0, 0, 0, s.z)).multiply(rot.clone().transpose());
    A.push(m); b.push(bp.clone().sub(bp.clone().applyMatrix3(m)));
    const r = q.clone().multiply(bq.clone().invert());
    R.push(r); T.push(p.clone().sub(bp.clone().applyQuaternion(r)));
  }
  const D = R.map((r, i) => new THREE.Quaternion(T[i].x, T[i].y, T[i].z, 0).multiply(r)).map((d) => [d.x / 2, d.y / 2, d.z / 2, d.w / 2]);
  const out = new Float32Array(pos.length), v = new THREE.Vector3(), t = new THREE.Vector3(), ps = new THREE.Vector3();
  const home = a.position, yaw = -a.heading, up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pos.length / 3; i++) {
    const real = [0, 0, 0, 0], dual = [0, 0, 0, 0]; let W = 0; ps.set(0, 0, 0);
    const r0 = R[SI[i * 4]];
    for (let k = 0; k < 4; k++) {
      const w = SW[i * 4 + k], j = SI[i * 4 + k];
      if (w <= 0) continue;
      W += w;
      ps.addScaledVector(t.fromArray(pos, i * 3).applyMatrix3(A[j]).add(b[j]), w);
      const g = R[j].dot(r0) < 0 ? -w : w, r = [R[j].x, R[j].y, R[j].z, R[j].w];
      for (let c = 0; c < 4; c++) { real[c] += g * r[c]; dual[c] += g * D[j][c]; }
    }
    ps.divideScalar(W);
    const L = Math.hypot(...real);
    const [x, y, z, w] = real.map((c) => c / L), [dx, dy, dz, dw] = dual.map((c) => c / L);
    v.copy(ps).applyQuaternion(new THREE.Quaternion(x, y, z, w));
    v.x += 2 * (w * dx - dw * x + (y * dz - z * dy));
    v.y += 2 * (w * dy - dw * y + (z * dx - x * dz));
    v.z += 2 * (w * dz - dw * z + (x * dy - y * dx));
    v.sub(home).applyAxisAngle(up, yaw).toArray(out, i * 3);
  }
  return out;
}

/** Turns a run of bones about the first one's joint, across the animal (it faces +z here): + tips down. */
function tip(a, names, angle, turn = "makeRotationX") {
  const by = a.render.skeleton.byName, o = new THREE.Vector3().setFromMatrixPosition(by[names[0]].matrixWorld);
  const m = new THREE.Matrix4().makeTranslation(o).multiply(new THREE.Matrix4()[turn](angle)).multiply(new THREE.Matrix4().makeTranslation(o.clone().negate()));
  for (const n of names) by[n]?.matrixWorld.premultiply(m);
}

const TAIL = Array.from({ length: 10 }, (_, i) => `tail${i}`);
/** At rest the library wraps the tail under the belly, where it cannot be seen: uncurl it along the ground behind. */
const tailOut = (a) => { for (let i = 1; i < 9; i++) tip(a, TAIL.slice(i), 0.36, "makeRotationY"); };

/** White socks, bib, muzzle and tail tip: the marks that say "cat" at twenty pixels. `back` and `front` end the standing skin. */
function white(x, y, z, back, front) {
  const socks = y < 0.045, muzzle = z > front - 0.04 && y < 0.245, tip = z < back + 0.06;
  const bib = z > 0.07 && y > 0.1 && y < 0.2 && Math.abs(x) < 0.04;
  return socks || muzzle || tip || bib ? 0.85 : 0;
}

/** Tabby stripes for a skin too coarse for the library's fur shader: bars down the flanks, rings on tail and legs. */
function tabby(x, y, z) {
  const flank = Math.sin(z * 92 + Math.abs(x) * 16 + Math.sin(y * 30) * 0.7), ring = Math.sin(y * 105);
  const legs = y < 0.13 ? 1 : 0, tail = z < -0.2 ? 1 : 0;
  const bar = Math.max(0, tail ? Math.sin((y - z) * 80) : legs ? ring * 0.75 : flank);
  const belly = !legs && !tail && y < 0.16 ? 0.35 : 1, spine = !tail && y > 0.235 && Math.abs(x) < 0.02 && z < 0.12 ? 0.8 : 0;
  return Math.max(bar ** 0.7 * belly, spine);
}

/** The loop with the best seam in a capture: start and length in captured frames. */
function bestLoop(caps, min, max) {
  const d = (a, b) => { let e = 0; for (let i = 0; i < a.length; i += 33) e += Math.abs(a[i] - b[i]); return e; };
  let best = { e: Infinity, s: 0, n: 0 };
  for (let n = min; n <= max; n++) for (let s = 0; s + n + 1 < caps.length; s += 2) {
    const e = d(caps[s], caps[s + n]) + d(caps[s + 1], caps[s + n + 1]);
    if (e < best.e) best = { e, s, n };
  }
  return best;
}

/** For each low vertex: the source triangle it lies on, barycentric weights, and its offset along that normal. */
function bind(low, src, index) {
  const tri = new THREE.Triangle(), p = new THREE.Vector3(), c = new THREE.Vector3(), bc = new THREE.Vector3(), n = new THREE.Vector3();
  const out = [];
  for (let i = 0; i < low.length / 3; i++) {
    p.fromArray(low, i * 3); let best = Infinity, hit = null;
    for (let f = 0; f < index.length; f += 3) {
      tri.setFromAttributeAndIndices({ getX: (k) => src[k * 3], getY: (k) => src[k * 3 + 1], getZ: (k) => src[k * 3 + 2] }, index[f], index[f + 1], index[f + 2]);
      if (tri.getArea() < 1e-12) continue;
      tri.closestPointToPoint(p, c); const e = c.distanceToSquared(p);
      if (e < best && tri.getBarycoord(c, bc)) { best = e; tri.getNormal(n); hit = { v: [index[f], index[f + 1], index[f + 2]], w: bc.toArray(), o: Math.max(-0.006, Math.min(0.006, p.clone().sub(c).dot(n))) }; }
    }
    out.push(hit);
  }
  return out;
}
function carry(bound, src) {
  const out = new Float32Array(bound.length * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  bound.forEach(({ v, w, o }, i) => {
    a.fromArray(src, v[0] * 3); b.fromArray(src, v[1] * 3); c.fromArray(src, v[2] * 3);
    n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    a.multiplyScalar(w[0]).addScaledVector(b, w[1]).addScaledVector(c, w[2]).addScaledVector(n, o).toArray(out, i * 3);
  });
  return out;
}
function normals(pos, index) {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex([...index]); g.computeVertexNormals();
  return g.getAttribute("normal").array;
}

async function bake({ name, species, coats, opts, voxel, tris, clips, stripe, spread, belly }) {
  const make = (variant) => createAnimal(species, { seed: 3, quality: "crowd", worker: false, ...opts, variant });
  const lead = await make(coats[0]);
  for (let i = 0; i < 30; i++) lead.update(1 / FPS);
  const rest = skin(lead), index = Array.from(lead.data.index);
  // feet that touch would be wrapped into one: hold the two sides apart below the belly while the skin is made
  const wide = rest.map((v, i) => (i % 3 ? v : v + Math.sign(v) * spread * Math.min(1, Math.max(0, (belly - rest[i + 1]) / 0.05))));
  writeFileSync(join(tmp, "in.json"), JSON.stringify({ pos: Array.from(wide), index }));
  console.log(name, execFileSync(BLENDER, ["--background", "--python", join(here, "reduce.py"), "--", join(tmp, "in.json"), join(tmp, "out.json"), String(voxel), String(tris)], { encoding: "utf8" }).split("\n").find((l) => l.startsWith("{")));
  const low = JSON.parse(readFileSync(join(tmp, "out.json"), "utf8"));
  const bound = bind(low.pos, wide, index);
  const nV = bound.length;

  // coats: the same skin coloured from each variant, matched on the body scaled to the same size; eyes painted on
  const colors = [];
  const at = carry(bound, rest);
  let back = 0, front = 0;
  for (let i = 2; i < at.length; i += 3) { back = Math.min(back, at[i]); front = Math.max(front, at[i]); }
  for (const coat of coats) {
    const a = coat === coats[0] ? lead : await make(coat);
    if (a !== lead) for (let i = 0; i < 30; i++) a.update(1 / FPS);
    const P = a === lead ? rest : skin(a), box = (q) => new THREE.Box3().setFromArray(q);
    const s0 = box(rest).getSize(new THREE.Vector3()), s1 = box(P).getSize(new THREE.Vector3());
    const eyes = a.object.children.length ? [] : [];
    a.object.updateMatrixWorld(true);
    a.object.traverse((o) => { if (/^eye\d/.test(o.name)) eyes.push(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).sub(a.position)); });
    for (let i = 0; i < nV; i++) {
      const x = at[i * 3] * s1.x / s0.x, y = at[i * 3 + 1] * s1.y / s0.y, z = at[i * 3 + 2] * s1.z / s0.z;
      // the average of the nearest few keeps small markings without speckle
      const near = [];
      for (let j = 0; j < P.length / 3; j++) { const e = (P[j * 3] - x) ** 2 + (P[j * 3 + 1] - y) ** 2 + (P[j * 3 + 2] - z) ** 2; if (near.length < 4 || e < near[3][0]) { near.push([e, j]); near.sort((m, n) => m[0] - n[0]); near.length = Math.min(4, near.length); } }
      const c = [0, 1, 2].map((k) => near.reduce((s, [, j]) => s + a.data.tint[j * 4 + k], 0) / near.length);
      if (stripe) { const k = 0.72 * tabby(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]); stripe.forEach((v, j) => { c[j] += (v - c[j]) * k; });
        const w = white(at[i * 3], at[i * 3 + 1], at[i * 3 + 2], back, front); [0.8, 0.74, 0.62].forEach((v, j) => { c[j] += (v - c[j]) * w; }); }
      colors.push(...c.map((v) => Math.round(255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2))), 255);
    }
    for (const e of eyes) { let b = 0, d = Infinity; for (let i = 0; i < nV; i++) { const q = Math.hypot(at[i * 3] - e.x, at[i * 3 + 1] - e.y, at[i * 3 + 2] - e.z); if (q < d) { d = q; b = i; } } const o = colors.length - nV * 4 + b * 4; colors[o] = 26; colors[o + 1] = 20; colors[o + 2] = 16; }
  }

  const rows = [], info = {};
  for (const c of clips) {
    const a = await make(coats[0]);
    c.start?.(a);
    const caps = [];
    for (let i = 0; i < (c.warm + c.take) * FPS; i++) { c.tick?.(a, i / FPS); a.update(1 / FPS); c.pose?.(a, i / FPS); if (i >= c.warm * FPS) caps.push(carry(bound, skin(a))); }
    const L = bestLoop(caps, Math.round(c.loop[0] * FPS), Math.round(c.loop[1] * FPS));
    info[c.name] = { row: rows.length, frames: c.frames, seconds: +(L.n / FPS).toFixed(3), ...(c.speed ? { speed: +c.speed(a).toFixed(3) } : {}) };
    for (let f = 0; f < c.frames; f++) {
      const u = (f / c.frames) * L.n, i = L.s + Math.floor(u), k = u % 1, w = Math.max(0, (u / L.n - 0.75) * 4);
      // the last quarter eases into the frame before the start, so the loop closes exactly
      const out = new Float32Array(nV * 3), back = Math.max(0, i - L.n);
      for (let j = 0; j < out.length; j++) { const v = caps[i][j] * (1 - k) + caps[i + 1][j] * k, z = i - L.n >= 0 ? caps[back][j] : v; out[j] = v + (z - v) * w; }
      rows.push(out);
    }
    console.log(" ", c.name, JSON.stringify(info[c.name]), "seam", (L.e / (caps[0].length / 33) / 2 * 1000).toFixed(2), "mm");
    a.dispose();
  }
  let m = 0; for (const r of rows) for (const v of r) m = Math.max(m, Math.abs(v));
  const pos = new Int16Array(rows.length * nV * 3), nrm = new Int8Array(rows.length * nV * 3);
  rows.forEach((r, k) => { const n = normals(r, low.index); for (let i = 0; i < nV * 3; i++) { pos[k * nV * 3 + i] = Math.round((r[i] / m) * 32767); nrm[k * nV * 3 + i] = Math.round(n[i] * 127); } });
  const head = Buffer.from(JSON.stringify({ vertices: nV, triangles: low.index.length / 3, rows: rows.length, coats, scale: m, clips: info }));
  const pad = Buffer.alloc((4 - ((8 + head.length) % 4)) % 4, 32);
  const size = Buffer.alloc(8); size.write("YARD", 0, "latin1"); size.writeUInt32LE(head.length + pad.length, 4);
  const bytes = (t) => Buffer.from(t.buffer, t.byteOffset, t.byteLength);
  const file = Buffer.concat([size, head, pad, bytes(new Uint16Array(low.index)), Buffer.alloc((low.index.length * 2) % 4), bytes(pos), Buffer.alloc(pos.byteLength % 4), bytes(new Uint8Array(colors)), bytes(nrm)]);
  writeFileSync(join(OUT, `yard_${name}.bin`), file);
  console.log(" ", `yard_${name}.bin`, (file.length / 1024).toFixed(0), "KB");
}

const only = process.argv[2];
const go = (speed) => (a) => a.move({ speed: speed(a), heading: 0 });
if (!only || only === "hen") await bake({
  name: "hen", species: "chicken", coats: ["red", "speckled", "buff"], opts: { sex: "female", age: "adult" }, voxel: 0.006, tris: 760, spread: 0.012, belly: 0.11,
  clips: [
    { name: "idle", warm: 1, take: 5, loop: [2, 4], frames: 16 },
    { name: "walk", start: go((a) => a.gears.walk), warm: 2, take: 3, loop: [0.4, 1.4], frames: 16, speed: (a) => a.speed },
    { name: "run", start: go((a) => a.gears.run * 1.25), warm: 2, take: 2, loop: [0.2, 0.8], frames: 12, speed: (a) => a.speed },
    // the library's hen rakes with one foot, then the other, then pecks the cleared spot
    { name: "forage", start: (a) => void a.play("eat", { duration: 30, loop: true }), warm: 2, take: 9, loop: [3, 6], frames: 48 },
  ],
});
if (!only || only === "cat") await bake({
  name: "cat", species: "cat", coats: ["ginger"], stripe: [0.26, 0.075, 0.018], opts: { age: "adult" }, voxel: 0.0075, tris: 1300, spread: 0.03, belly: 0.15,
  clips: [
    { name: "idle", warm: 1, take: 5, loop: [2, 4], frames: 12 },
    { name: "walk", start: go((a) => a.gears.walk), warm: 2, take: 3, loop: [0.4, 1.6], frames: 16, speed: (a) => a.speed },
    { name: "run", start: go((a) => a.gears.bound), warm: 2, take: 2, loop: [0.2, 0.9], frames: 12, speed: (a) => a.speed },
    { name: "sit", start: (a) => void a.play("sit"), pose: tailOut, warm: 4, take: 5, loop: [2, 4], frames: 12 },
    { name: "groom", start: (a) => void a.play("sit"), tick: (a, t) => { if (Math.abs(t - 3) < 0.5 / FPS) void a.play("groom", { duration: 60, side: 1 }); }, warm: 5, take: 9, loop: [2.58, 2.62],
      // the library's washing is a few millimetres of movement; from across a yard it has to read, so the head dips to the paw and the paw strokes up
      pose: (a, t) => { const w = Math.min(1, Math.max(0, (t - 3.6) / 0.8)), s = Math.sin((t * Math.PI * 2 * 4) / 2.6); tip(a, ["neck1", "neck2", "head", "jaw", "earL", "earR", "whiskerL", "whiskerR"], w * (0.16 + 0.24 * s)); tip(a, ["radiusL", "metacarpusL", "fpawL"], -w * (0.45 - 0.3 * s)); tailOut(a); }, frames: 40 },
    { name: "loaf", start: (a) => void a.play("loaf"), pose: tailOut, warm: 5, take: 5, loop: [2, 4], frames: 12 },
  ],
});
