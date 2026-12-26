/** Bosses, the steed, the dog, the townsfolk of the crowd and the yard animals. */
import * as THREE from "three";
import type { Action, Subject } from "./record.ts";
import { FINGERS, clipLength, wait, world, type Maker } from "./page.ts";
import { Fitted } from "./fit.ts";
import { Cookie } from "/src/game/play/boss.ts";
import { createBoe } from "/src/game/play/bosses/boe.ts";
import { createFinlay } from "/src/game/play/bosses/finlay.ts";
import { createBram } from "/src/game/play/bosses/bram.ts";
import { createGraveKing } from "/src/game/play/bosses/graveking.ts";
import { createStevie } from "/src/game/play/bosses/stevie.ts";
import { loadShiftBelow } from "/src/game/play/bosses/shift-below.ts";
import { SteedBody } from "/src/game/play/steed.ts";
import { COSTUMES } from "/src/game/play/crowd.ts";
import { bakeCostume, __parts, __CLIPS, __RATE } from "/src/game/engine/crowd.ts";
import { readYardModel } from "/src/game/engine/yardAnimals.ts";
import { createAnimal } from "/src/game/vendor/procedural-animals/src/index.js";

type Any = any;
type Move = { loop?: boolean; strike?: number; mv?: number; phase?: number; combo?: number; rise?: Rise; name?: string; settle?: number; side?: number; hold?: boolean };
/** how high the game carries the body through a state, [from, to, arc]: the clip itself stays on the ground */
type Rise = [from: number, to: number, arc: number];

/** One clip per state of a boss, each at its own length; a looping state is held at its middle. */
function states(b: Any, root: THREE.Object3D, env: Any, calm: string, list: [string, number, Move?][], drive?: ((dt: number) => void) | null, mend?: () => void): Action[] {
  return list.map(([st, dur, m = {}]) => {
    const put = () => { b.x = b.z = b.yaw = 0; b.y = 0; };
    const go = (s: string, d: number) => { b.st = s; b.t = d; b.dur = d; };
    const step = (dt: number) => {
      env.time += dt;
      if (m.loop) { b.t = dur * 0.5 + dt; b.dur = dur; }
      put();
      if (drive) { if (!m.loop) b.t -= dt; put(); drive(dt); } else b.update(dt, true);
      b.x = b.z = b.yaw = 0;
      if (b.rig) { b.rig.group.position.x = 0; b.rig.group.position.z = 0; b.rig.group.rotation.y = 0; }
    };
    const loud = b.phaseN;
    return {
      name: m.name ?? st, loop: m.loop, dur: m.loop ? 6 : dur, strike: m.strike, settle: m.loop ? m.settle ?? 2 : 0, ref: m.mv && m.loop ? m.mv : 0,
      period: b.actor ? clipLength(b.actor) : undefined,
      meta: { state: st, seconds: dur, phase: m.phase ?? 1, ...(m.rise ? { rise: m.rise } : {}) },
      begin: () => {
        mend?.();
        b.phaseN = loud; b.comboI = 0; b.mv = 0; b.deadT = 0; b.flash = 0; b.y = 0;
        go(calm, 9);
        for (let i = 0; i < 24; i++) { b.t = 5; b.x = b.z = b.yaw = 0; env.time += 1 / 30; drive ? drive(1 / 30) : b.update(1 / 30, true); }
        b.phaseN = m.phase ?? 1; b.comboI = m.combo ?? 0; b.comboN = 3; b.mv = m.mv ?? 0; b.side = m.side ?? 1;
        go(st, dur);
        if (m.loop) b.t = dur * 0.5;
        root.updateMatrixWorld(true);
      },
      step,
    } as Action;
  });
}

/** the figure alone: rings on the ground, sparks and toys are the game's to draw */
const only = (root: THREE.Object3D, keep: THREE.Object3D) => { for (const c of [...root.children]) if (c !== keep) root.remove(c); };

async function cookie(): Promise<Subject> {
  const root = new THREE.Group(), env = world(root), b: Any = new Cookie(env, root, [], new THREE.Object3D());
  b.puppet = true;
  only(root, b.rig.group);
  b.st = "idle";
  const actions = states(b, root, env, "idle", [
    ["idle", 3, { loop: true }], ["waddle", 3, { loop: true, mv: 1.4, name: "walk" }], ["dormant", 3, { loop: true }], ["intro", 3], ["pecktell", 0.75], ["peck", 0.3, { strike: 0.02 }], ["slidetell", 0.75], ["slide", 1.05, { strike: 0.1 }],
    ["call", 1.6], ["bow", 0.8], ["spin", 1.8, { strike: 0.2 }], ["beamtell", 0.9], ["beam", 0.55, { strike: 0.02 }], ["climb", 1.1], ["perch", 0.5, { loop: true, rise: [2.15, 2.15, 0] }], ["slamtell", 1.15, { rise: [2.15, 2.15, 0] }],
    ["slam", 0.65, { strike: 0.65, rise: [2.15, 0, 4.5] }], ["land", 2], ["hurt", 1.1], ["dizzy", 1.4, { loop: true }], ["phase", 1.6, { phase: 2 }], ["dying", 4.2, { name: "dead" }],
  ]);
  return { id: "boss_cookie", root, actions, height: b.rig.height, atlas: 512, meta: { group: "boss", id: "cookie" }, sockets: b.rig.sockets };
}

async function boe(): Promise<Subject> {
  const root = new THREE.Group(), env = world(root), b: Any = createBoe(env, root);
  b.puppet = true;
  only(root, b.rig.group);
  b.st = "idle"; b.phaseN = 1;
  const actions = states(b, root, env, "idle", [
    ["idle", 3, { loop: true }], ["play", 3, { loop: true }], ["dormant", 3, { loop: true }], ["idle", 3, { loop: true, mv: 2, name: "walk" }], ["idle", 3, { loop: true, mv: 5, name: "run" }], ["intro", 1.6], ["lick", 1.5], ["glow", 1.4], ["chargetell", 0.75], ["charge", 1, { loop: true, mv: 9 }],
    ["niptell", 0.45], ["nip", 0.28, { strike: 0.02 }], ["fetch", 2.6, { loop: true, mv: 4 }], ["drop", 0.6], ["pouncetell", 0.7], ["pounce", 0.55, { strike: 0.55, rise: [0, 0, 2] }], ["pulsetell", 0.95], ["pulse", 0.8, { strike: 0.02 }], ["phase", 1.8, { phase: 2 }],
    ["lift", 0.8, { phase: 3, rise: [0, 5, 0] }], ["fly", 1.8, { phase: 3, loop: true, rise: [5, 5, 0] }], ["divetell", 0.9, { phase: 3, rise: [5, 5, 0] }], ["dive", 0.45, { phase: 3, strike: 0.45, rise: [5, 0, 0] }], ["land", 2.2, { phase: 3 }],
    ["idle", 3, { phase: 3, loop: true, name: "idle_3" }], ["idle", 3, { phase: 3, loop: true, mv: 5, name: "run_3" }], ["recover", 1, { loop: true }], ["dizzy", 1.6, { loop: true }], ["hurt", 1.1], ["roll", 0.7], ["dying", 3.4, { name: "dead" }],
  ], null, () => {
    // the collar he lost in the clip before goes back round his neck
    if (!b.collarFall) return;
    b.collarFall = null;
    b.rig.bones.neck.add(b.collar);
    b.collar.position.copy(b.collarHome.p); b.collar.quaternion.copy(b.collarHome.q); b.collar.scale.copy(b.collarHome.s);
  });
  return { id: "boss_boe", root, actions, height: b.rig.height ?? 2.6, atlas: 512, meta: { group: "boss", id: "boe" }, finish: () => { b.phaseN = 3; b.st = "glow"; b.t = b.dur = 1; b.present(0.01); } };
}

async function duel(id: string, make: (env: Any, root: THREE.Object3D) => Any): Promise<Subject> {
  const root = new THREE.Group(), env = world(root), b: Any = make(env, root);
  b.puppet = true;
  await wait(() => b.actor, 60000, id);
  // regalia and weapons arrive after the body
  await new Promise((r) => setTimeout(r, 2500));
  only(root, b.rig.group);
  const brute = id === "bram";
  b.st = "stalk";
  const slams: [string, number, Move?][] = brute
    ? [["chargetell", 0.9], ["charge", 1, { loop: true, mv: 7 }], ["leaptell", 0.7], ["leap", 0.6, { strike: 0.6, rise: [0, 0, 2.2] }], ["slam", 0.3, { strike: 0.02 }], ["enrage", 1.5, { phase: 2 }]]
    : [["guard", 2, { loop: true }], ["riptell", 0.3], ["ripost", 0.22, { strike: 0.02 }], ["lungetell", 0.6], ["lunge", 0.4, { strike: 0.1 }], ["leaptell", 0.7], ["leap", 0.6, { strike: 0.6, rise: [0, 0, 2] }], ["slam", 0.3, { strike: 0.02 }], ["evade", 0.45], ["helm", 1.7, { phase: 2 }], ["rite", 2, { loop: true, phase: 3 }], ["weak", 2.5, { loop: true, phase: 3 }]];
  const actions = states(b, root, env, "stalk", [
    ["stalk", 3, { loop: true, name: "idle" }], ["dormant", 3, { loop: true }], ["stalk", 3, { loop: true, mv: 1.5, name: "walk" }], ["stalk", 3, { loop: true, mv: 3.6, name: "run" }], ["intro", 3],
    ["tell", 0.65, { name: "tell_1" }], ["swing", 0.28, { strike: 0.02, name: "swing_1" }], ["tell", 0.65, { combo: 1, name: "tell_2" }], ["swing", 0.28, { combo: 1, strike: 0.02, name: "swing_2" }], ["tell", 0.65, { combo: 2, name: "tell_3" }], ["swing", 0.28, { combo: 2, strike: 0.02, name: "swing_3" }],
    ...slams, ["recover", 0.9], ["stagger", 1.6, { loop: true }], ["hurt", 0.75], ["dying", 3.5, { name: "dead" }],
  ]);
  return { id: "boss_" + id, root, actions, height: b.rig.height, fold: FINGERS, atlas: 1024, meta: { group: "boss", id }, sockets: { hand_r: b.actor.handR ?? b.rig.sockets?.gripR, hand_l: b.actor.handL ?? b.rig.sockets?.gripL } };
}

async function shift(): Promise<Subject[]> {
  const root = new THREE.Group(), env = world(root), b: Any = (await loadShiftBelow())(env, root);
  b.cx = b.cz = 0;
  b.st = "rest"; b.t = b.dur = 1;
  const props = new THREE.Group();
  props.add(b.cageB, b.wheels[0].parent);
  for (const c of props.children) { c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.visible = true; }
  const [cage, post] = [b.cageB, b.wheels[0].parent] as THREE.Object3D[];
  b.cageB = new THREE.Object3D();
  root.remove(b.extras);
  only(root, b.group);
  const drive = (dt: number) => b.present(dt);
  const actions = states(b, root, env, "rest", [
    ["rest", 3, { loop: true, name: "idle" }], ["intro", 2.6], ["haul", 3, { loop: true, mv: 1.2, name: "walk" }], ["swaytell", 1], ["sway", 0.45, { strike: 0.12 }], ["lashtell", 1], ["lash", 0.4, { strike: 0.08 }], ["hoist", 1.2], ["fall", 0.45, { strike: 0.45 }], ["jam", 2.4, { loop: true }], ["stopped", 3, { loop: true }], ["stagger", 1.6, { loop: true }], ["surge", 1.5, { phase: 2 }], ["dying", 2.4, { name: "dead" }],
  ], drive);
  const still = (id: string, o: THREE.Object3D, extra: Action[] = []): Subject => { const g = new THREE.Group().add(o); return { id, root: g, actions: [{ name: "idle", loop: true, dur: 0.5, settle: 0, period: () => 0.5, step: () => {} }, ...extra], atlas: 512, meta: { group: "prop" } }; };
  const wheel = b.wheels[0];
  return [
    { id: "boss_shift_below", root, actions, height: 3.6, atlas: 512, meta: { group: "boss", id: "shift_below" } },
    still("prop_shift_cage", cage),
    still("prop_shift_crank", post, [{ name: "turn", dur: 1, begin: () => (wheel.rotation.z = 0), step: (dt: number) => (wheel.rotation.z += 7 * dt) }]),
  ];
}

async function steed(): Promise<Subject> {
  const s: Any = new SteedBody(), root = new THREE.Group().add(s.group);
  await wait(() => s.ready, 60000, "steed");
  let v = 0;
  const step = (dt: number) => s.update(dt, v);
  const loop = (name: string, speed: number): Action => ({ name, loop: true, dur: 4, settle: 2.5, ref: speed, period: clipLength(s.actor), begin: () => { v = 0; for (let i = 0; i < 30; i++) step(1 / 30); v = speed; }, step });
  const seat = new THREE.Object3D();
  seat.name = "seat";
  s.saddle.add(seat);
  return { id: "steed", root, actions: [loop("idle", 0), loop("walk", 2.4), loop("trot", 6.6), loop("run", 7.6), loop("sprint", 10.8)], height: 2.1, atlas: 512, sockets: { seat }, meta: { group: "steed" } };
}

/** The companion: its bones are placed by the library in the world; they are read back about its own feet. */
async function dog(): Promise<Subject> {
  const a: Any = await createAnimal("dog", { seed: 17, quality: "medium", worker: false, position: new THREE.Vector3() });
  const root = new THREE.Group(), sk = a.render.skeleton, d = a.data;
  const byName = new Map<string, number>(sk.bones.map((b: Any, i: number) => [b.name, i]));
  const bones: THREE.Bone[] = sk.bones.map((b: Any) => { const n = new THREE.Bone(); n.name = b.name; n.matrixAutoUpdate = false; return n; });
  const parent = d.bones.map((b: Any, i: number) => (typeof b.parent === "number" ? b.parent : typeof b.parent === "string" ? byName.get(b.parent) ?? -1 : -1));
  bones.forEach((b, i) => (parent[i] >= 0 && parent[i] !== i ? bones[parent[i]] : root).add(b));
  const g = new THREE.BufferGeometry(), n = d.pos.length / 3;
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(d.pos), 3));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array(d.skinIndex), 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(new Float32Array(d.skinWeight), 4));
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) col[i * 3 + k] = Math.max(0, d.tint[i * 4 + k]);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(Array.from(d.index));
  g.computeVertexNormals();
  const body = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  body.name = "dog";
  body.userData.rim = body.material.userData.rim = true;
  root.add(body);
  body.bind(new THREE.Skeleton(bones, sk.inverses.map((m: THREE.Matrix4) => m.clone())), new THREE.Matrix4());
  for (const e of d.eyes ?? []) {
    const b = typeof e.bone === "number" ? e.bone : byName.get(e.bone) ?? byName.get("head")!;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1a0f08, roughness: 0.15 }));
    const r = Array.isArray(e.scale) ? Math.max(...e.scale) : typeof e.scale === "number" ? e.scale : 0.012;
    const at = new THREE.Vector3(...((e.c ?? [e.x, e.y, e.z]) as [number, number, number]));
    eye.position.copy(at.applyMatrix4(sk.inverses[b]));
    eye.scale.setScalar(Math.min(0.02, r));
    bones[b].add(eye);
  }
  const m = new THREE.Matrix4(), home = new THREE.Matrix4();
  const step = (dt: number) => {
    a.update(dt);
    home.makeRotationY(a.heading).setPosition(a.position).invert();
    const w = sk.bones.map((b: Any) => home.clone().multiply(b.matrixWorld));
    bones.forEach((b, i) => { b.matrix.copy(parent[i] >= 0 && parent[i] !== i ? m.copy(w[parent[i]]).invert().multiply(w[i]) : w[i]); });
  };
  const loop = (name: string, speed: number): Action => ({ name, loop: true, dur: 4, settle: speed ? 5 : 0.5, ref: speed, begin: () => { a.stop(); for (let i = 0; i < 60; i++) step(1 / 30); a.move({ speed, heading: 0 }); }, step });
  const act = (name: string, how: string): Action => ({ name, loop: true, dur: 5, settle: 4, begin: () => { a.stop(); for (let i = 0; i < 60; i++) step(1 / 30); void a.play(how); }, step });
  return { id: "companion_dog", root, actions: [loop("idle", 0), loop("walk", a.gears.walk ?? 1.5), loop("run", a.gears.trot ?? 3.2), loop("sprint", 6), act("greet", "stand"), act("playbow", "sit"), act("sniff", "eat"), act("dig", "eat")], height: 0.7, meta: { group: "companion", limit: 4200 } };
}

async function townsman(i: number): Promise<Subject> {
  const c = COSTUMES[i], { geometry: g, vat } = bakeCostume(c), all = vat.image.data as Float32Array, n = g.getAttribute("position").count;
  const at = g.getAttribute("position"), scale = c.height / 1.75, label: string[] = [];
  let v = 0;
  for (const p of __parts(c)) for (let j = 0, m = p.geo.getAttribute("position").count; j < m; j++, v++) label.push(p.kind === "static" ? (at.getY(v) / scale > 0.86 ? "static" : at.getY(v) / scale > 0.45 ? "lap" : "hem") : p.kind);
  if (label.length !== n) throw new Error("the parts are not in the order of the body");
  const rows = Array.from({ length: all.length / (n * 4) }, (_, r) => { const f = new Float32Array(n * 3); for (let k = 0; k < n; k++) for (let x = 0; x < 3; x++) f[k * 3 + x] = all[(r * n + k) * 4 + x]; return f; });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  mat.userData.rim = true;
  const fit = new Fitted(g, mat, rows, label, 0, "torso");
  const per = rows.length / __CLIPS.length, part = g.getAttribute("aPart"), paint = g.getAttribute("color");
  const pace = (x: string) => (x === "walk" || x === "carry" ? 4 * 0.93 * Math.sin(0.36) * scale * (c.cut === "cloak" ? 0.7 : 1) : 0);
  return {
    id: "crowd_" + i, root: fit.root, height: c.height, meta: { group: "crowd", cut: c.cut, hat: c.hat ?? "", error: fit.error },
    slotOf: (m, k) => { const s = fit.source(m, k), a = Math.round(part.getX(s)); return a ? [a, paint.getX(s), paint.getY(s), paint.getZ(s)] : null; },
    actions: __CLIPS.map((name: string, k: number) => fit.clip(name, k * per, per, 1 / __RATE[name], pace(name))),
  };
}

async function yard(kind: "hen" | "cat"): Promise<Subject[]> {
  const buf = await (await fetch(`/src/game/assets/yard_${kind}.bin`)).arrayBuffer(), d: Any = readYardModel(buf), size = kind === "hen" ? 1.2 : 1.35;
  const rows = Array.from({ length: d.rows }, (_, r) => Float32Array.from(d.position.subarray(r * d.vertices * 3, (r + 1) * d.vertices * 3), (x: number) => (x / 32767) * d.scale * size));
  const out: Subject[] = [];
  let weights: Fitted | null = null;
  for (let c = 0; c < d.coats.length; c++) {
    const g = new THREE.BufferGeometry(), col = new Float32Array(d.vertices * 3), lin = new THREE.Color();
    for (let i = 0; i < d.vertices; i++) { const o = (c * d.vertices + i) * 4; lin.setRGB(d.color[o] / 255, d.color[o + 1] / 255, d.color[o + 2] / 255, THREE.SRGBColorSpace); lin.toArray(col, i * 3); }
    g.setAttribute("position", new THREE.BufferAttribute(rows[d.clips.idle?.row ?? 0].slice(), 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(Array.from(d.index));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    mat.userData.rim = true;
    const fit = new Fitted(g, mat, rows, null, kind === "hen" ? 12 : 18, "body", weights);
    weights ??= fit;
    out.push({
      id: "yard_" + kind + (c ? "_v" + c : ""), root: fit.root, height: kind === "hen" ? 0.45 : 0.4, meta: { group: "yard", kind, coat: d.coats[c], error: fit.error },
      actions: Object.entries(d.clips as Record<string, Any>).sort(([a]) => (a === "idle" ? -1 : 0)).map(([name, k]) => fit.clip(name, k.row, k.frames, k.seconds, (k.speed ?? 0) * size)),
    });
  }
  return out;
}

export function beasts(book: Map<string, Maker>) {
  book.set("boss_cookie", cookie);
  book.set("boss_boe", boe);
  book.set("boss_finlay", () => duel("finlay", createFinlay as Any));
  book.set("boss_grave_king", () => duel("grave_king", createGraveKing as Any));
  book.set("boss_stevie", () => duel("stevie", createStevie as Any));
  book.set("boss_bram", () => duel("bram", createBram as Any));
  book.set("boss_shift_below", shift as Any);
  book.set("steed", steed);
  book.set("companion_dog", dog);
  COSTUMES.forEach((_: Any, i: number) => book.set("crowd_" + i, () => townsman(i)));
  for (const k of ["hen", "cat"] as const) book.set("yard_" + k, () => yard(k) as Any);
}
