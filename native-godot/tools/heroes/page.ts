/**
 * What the Godot game needs of the five people and their suits, read off the browser game's own dressing and posing code, so
 * that nothing about how they fit or move is written down twice. Runs in a page (run.mjs); hands back plain numbers, which
 * thin.mjs and bake.gd turn into Godot's own files. Lengths are metres as the person stands in the game.
 */
import * as THREE from "three";
import { CAST, type PersonId } from "/src/game/cast.ts";
import { COATS, HAIRS, SKINS } from "/src/game/look.ts";
import { SPEEDS } from "/src/game/content.ts";
import { lookToHuman } from "/src/game/look.ts";
import { loadGobkit } from "/src/game/play/gobkit.ts";
import { __cloth, __fitsOf, __HAIR_GREY, __STRANDS, dress, fetchPerson } from "/src/game/engine/people.ts";
import { BODY, SUITS, cutFor } from "/src/game/engine/people-cut.ts";
import { circletGeometry } from "/src/game/engine/people-circlet.ts";
import { __STANCE } from "/src/game/engine/hall.ts";
import { Poser, buildRealisticHuman, poseHuman } from "/src/game/engine/rig.ts";
import { hitWindow } from "/src/game/engine/anim/markers.ts";
import { advanceHumanGait, gaitCadence, strideAmp } from "/src/game/engine/procedural-locomotion.ts";
import { GLB_HELD, secondHold, styleOf, weaponModel } from "/src/game/play/weapons.ts";
import { resolveWeapons01Held, weapons01Steel, weapons01Url } from "/src/game/engine/weapons01.ts";
import { PLAY_ITEMS } from "/src/game/data/items.ts";

type Any = any; // private fields are read here on purpose
export const PEOPLE: PersonId[] = ["hallam", "edric", "aldric", "corin", "isolde"];
const LETTERS = Object.keys(SUITS), none = "-----", at = (slot: number, letter: string) => none.slice(0, slot) + letter + none.slice(slot + 1);

/** Named arrays in one file, with a list of where each begins. */
class Raw {
  private list: Record<string, [type: string, at: number, count: number]> = {};
  private bytes: Uint8Array[] = [];
  private size = 0;
  put(name: string, a: Float32Array | Int32Array | Uint8Array) {
    this.list[name] = [a.constructor.name, this.size, a.length];
    const b = new Uint8Array(Math.ceil(a.byteLength / 4) * 4);
    b.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    this.bytes.push(b);
    this.size += b.length;
  }
  async save(id: string, meta: object) {
    const send = (name: string, body: BodyInit) => fetch("/__save/" + name, { method: "POST", body }).then((r) => { if (!r.ok) throw new Error(name + " not saved"); });
    await send(id + ".bin", new Blob(this.bytes as Any));
    await send(id + ".json", JSON.stringify({ ...meta, arrays: this.list }));
    return `${(this.size / 1e6).toFixed(1)} MB`;
  }
}

/** One mesh of a file, taken apart into its sections: each has points of its own, so any of them can be left out. A face goes where its first point does, as in the browser game. */
function sections(p: Any) {
  const of = new Map<number, { points: number[]; at: Map<number, number>; faces: number[] }>();
  for (let t = 0; t < p.index.length; t += 3) {
    const id = p.section[p.index[t]];
    let s = of.get(id);
    if (!s) of.set(id, (s = { points: [], at: new Map(), faces: [] }));
    for (let k = 0; k < 3; k++) {
      const v = p.index[t + k];
      let i = s.at.get(v);
      if (i === undefined) { s.at.set(v, (i = s.points.length)); s.points.push(v); }
      s.faces.push(i);
    }
  }
  return [...of].map(([id, s]) => ({ id, points: s.points, faces: Int32Array.from(s.faces) })).sort((x, y) => x.id - y.id);
}
type Section = ReturnType<typeof sections>[number];
const vec = (points: number[], size: number, f: (i: number, c: number) => number, T: Any = Float32Array) => { const out = new T(points.length * size); points.forEach((i, n) => { for (let c = 0; c < size; c++) out[n * size + c] = f(i, c); }); return out; };
/** Where the points of a section lie, and how much nearer than that they are drawn (a byte is 0.2 mm). */
function lying(raw: Raw, name: string, s: Section, position: Int16Array, unit: number) {
  raw.put(name + "/at", vec(s.points, 3, (i, c) => position[i * 4 + c] * unit));
  raw.put(name + "/lift", vec(s.points, 1, (i) => Math.min(255, Math.round(position[i * 4 + 3] / 2)), Uint8Array));
}
/** What does not change with who wears it or over what. `loaded`: the file's own mesh, for its finer normals. */
function shared(raw: Raw, name: string, s: Section, p: Any, loaded: THREE.Mesh) {
  const n = loaded.geometry.attributes.normal, { uv, skinIndex, skinWeight, kind } = p.shared;
  raw.put(name + "/normal", vec(s.points, 3, (i, c) => n.getComponent(i, c)));
  raw.put(name + "/uv", vec(s.points, 2, (i, c) => uv.getComponent(i, c)));
  raw.put(name + "/bone", vec(s.points, 4, (i, c) => skinIndex.getComponent(i, c), Int32Array));
  raw.put(name + "/weight", vec(s.points, 4, (i, c) => skinWeight.getComponent(i, c)));
  raw.put(name + "/face", s.faces);
  if (kind) raw.put(name + "/kind", vec(s.points, 4, (i, c) => Math.round(kind.getComponent(i, c) * 255), Uint8Array));
}
const mesh = async (file: string, name?: string) => { let out: THREE.Mesh | null = null; (await loadGobkit(file)).scene.traverse((o: Any) => { if (o.isMesh && (!name || o.name === name)) out = o; }); return out!; };
const metres = (frame: Any) => Math.cbrt(Math.abs(frame.inverses[0].determinant()));

/** A person's rig with their realistic body on it, and how much larger it stands than the numbers in the files. */
async function standing(who: PersonId, code = none) {
  const rig: Any = buildRealisticHuman(lookToHuman(CAST[who])), skin: Any = await dress(rig, CAST[who], code, false);
  return { rig, skin, scale: rig.group.scale.x * skin.k };
}

/** A person: joints, body and hair, and every way their own clothes give way to armour. */
async function person(who: PersonId) {
  const look = CAST[who], raw = new Raw(), bare: Any = await fetchPerson(look, none, false), { body, hair, frame } = bare.body, { rig, skin, scale } = await standing(who), unit = metres(frame) * scale;
  const B = sections(body), H = sections(hair), file = `/models/shared_player_${who}_a.glb`;
  for (const [p, list, m] of [[body, B, await mesh(file, "body")], [hair, H, await mesh(file, "hair")]] as [Any, Section[], THREE.Mesh][]) for (const s of list) {
    shared(raw, `${s.id}`, s, p, m);
    lying(raw, `${s.id}`, s, __cloth(p, who).position, unit);
    if (p.shade) raw.put(`${s.id}/shade`, vec(s.points, 1, (i) => Math.round(p.shade[i] * 255), Uint8Array));
    if (p.under) raw.put(`${s.id}/under`, vec(s.points, 1, (i) => Math.round(p.under[i] * 255), Uint8Array));
  }
  const ways: Record<string, string[]> = {}, on = async (code: string, ids: number[], key: string) => {
    const all: Any = await fetchPerson(look, code, false), fits: Any = __fitsOf(all), own = __cloth(body, who, fits.own).position, strands = __cloth(hair, who, fits.hair).position;
    for (const s of [...B, ...H]) if (ids.includes(s.id)) { lying(raw, `${s.id}:${key}`, s, H.includes(s) ? strands : own, unit); (ways[s.id] ??= []).push(key); }
  };
  const { neck, cuffed, tunic, belt, thigh, knee, shin, shaft } = BODY;
  for (const l of LETTERS) {
    await on(at(1, l), l === LETTERS[0] ? [neck, cuffed, BODY.hair] : [cuffed, BODY.hair], "chest-" + l);
    await on(at(2, l), [cuffed], "hands-" + l);
    await on(at(3, l), [tunic, belt], "legs-" + l);
    await on(at(4, l), SUITS[l].tall ? [thigh, knee, shin] : [shaft], "feet-" + l);
  }
  const joint = (i: number) => frame.at[i].toArray().map((x: number) => x * scale), ring = circletGeometry([body, hair], metres(frame), frame.at[frame.names.indexOf("Head")], false), g = ring.attributes;
  const floats = (a: Any, k = 1) => Float32Array.from({ length: a.count * a.itemSize }, (_, i) => a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize) * k);
  raw.put("circlet/at", floats(g.position, scale)); raw.put("circlet/normal", floats(g.normal)); raw.put("circlet/colour", floats(g.color)); raw.put("circlet/face", Int32Array.from(ring.index!.array));
  const hips = frame.names.indexOf("Hips"), hem = skin.hem[0].position.clone().add(frame.at[hips]).multiplyScalar(scale).toArray();
  // how far a shield is held off the arm by what is worn there: carried, and raised
  const slack: Record<string, number[]> = {};
  for (const code of [none, ...LETTERS.map((l) => at(1, l)), ...LETTERS.map((l) => at(2, l))]) slack[code] = (await standing(who, code)).skin.slack.map((x: number) => x * rig.group.scale.x);
  // the outer side of the left forearm, seen from its joint: the way a shield is pushed out
  const strap = new THREE.Vector3(1, 0, 0).applyQuaternion(skin.arm[0].fore.turn.clone().invert()).toArray();
  const size = await raw.save("person_" + who, {
    who, strap, names: frame.names, parent: frame.parent, joints: frame.names.map((_: string, i: number) => joint(i)), hem, hips, height: frame.height * scale, ways, slack, look,
    sections: [...B, ...H].map((s) => [s.id, s.points.length, s.faces.length / 3]),
  });
  return `${who}: ${[...B, ...H].reduce((n, s) => n + s.faces.length / 3, 0)} triangles, ${size}`;
}

/** A suit: what everyone's has in common, how it lies on each of the five, and how its skirt and legs give way to other pieces. */
async function suit(letter: string) {
  const { id } = SUITS[letter], raw = new Raw(), file = `/models/shared_armour_${id}_a.glb`, m = await mesh(file), ways: Record<string, string[]> = {};
  let S: Section[] = [];
  for (const who of PEOPLE) {
    const look = CAST[who], { scale } = await standing(who), get = async (code: string) => { const all: Any = await fetchPerson(look, code, false), i = all.plan.suits.findIndex((s: Any) => s.id === id); return { all, p: all.worn[i], fits: __fitsOf(all) as Any }; };
    const full = await get(letter.repeat(5)), unit = metres(full.all.body.frame) * scale;
    if (!S.length) { S = sections(full.p); for (const s of S) shared(raw, `${s.id}`, s, full.p, m); }
    for (const s of S) lying(raw, `${who}/${s.id}`, s, __cloth(full.p, who).position, unit);
    const [skirt, thighs] = [10, 30].map((k) => S.find((s) => s.id === k)!);
    for (const other of ["-", ...LETTERS.filter((l) => l !== letter)]) {
      const a = await get(`-${letter}-${other}-`), b = await get(`-${other}-${letter}-`);
      lying(raw, `${who}/10:${other}`, skirt, __cloth(a.p, who, a.fits.chest).position, unit);
      lying(raw, `${who}/30:${other}`, thighs, __cloth(b.p, who, b.fits.legs).position, unit);
    }
  }
  const size = await raw.save("suit_" + letter, { letter, id, ...SUITS[letter], sections: S.map((s) => [s.id, s.points.length, s.faces.length / 3]), ways });
  return `${id}: ${S.reduce((n, s) => n + s.faces.length / 3, 0)} triangles, ${size}`;
}

// ---------------------------------------------------------------------------------------------------------------- moves

/** What the hands hold while a set of moves is recorded: `item` is the model whose length a staff's bearer allows for. */
const HOLDS: Record<string, { family: string; item?: string }> = {
  bare: { family: "" }, one: { family: "sword", item: "wpn_iron_sword" }, two: { family: "greatsword", item: "wpn_steel_greatsword" }, pick: { family: "pick", item: "wpn_iron_pick" }, axe: { family: "axe", item: "wpn_iron_axe" },
  staff: { family: "staff", item: "wpn_ironwood_staff" }, spear: { family: "spear", item: "wpn_steel_spear" }, bow: { family: "bow", item: "wpn_iron_sword" },
};
/** metres a second at which walking and running are recorded; between them they are mixed */
const GAITS: [name: string, speed: number, sprint: boolean][] = [["walk", 1.3, false], ["jog", 2.6, false], ["run", SPEEDS.walk, false], ["sprint", SPEEDS.sprint, true]];
type Clip = { name: string; loop: boolean; fps: number; frames: number; strike?: number; speed?: number; seconds: number };

/** Every move of one person, with `hold` in hand and with or without a shield. */
async function moves(who: PersonId, hold: string, shield: boolean) {
  const { rig, skin, scale } = await standing(who), { family, item } = HOLDS[hold], g = rig.group, raw = new Raw(), list: Clip[] = [], armed = hold !== "bare", style = styleOf(family as Any);
  const bones: THREE.Bone[] = [...skin.bones, ...skin.hem], index = (n: string) => skin.frame.names.indexOf(n), RH = skin.bones[index("RightHand")], LH = skin.bones[index("LeftHand")], LF = skin.bones[index("LeftForeArm")];
  if (item) rig.sockets[hold === "bow" ? "gripL" : "gripR"].add(weaponModel(item));
  const board = new THREE.Object3D();
  board.position.set(0.06, 0.05, -0.1);
  board.rotation.set(0, Math.PI / 2, 0);
  if (shield) skin.holder("foreL").add(board);
  if (!armed && !shield) skin.stance = __STANCE[who];
  const poser = new Poser(rig), s: Any = {}, inv = new THREE.Matrix4(), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), z = new THREE.Vector3();
  let t = 10, phase = 0;
  const calm = () => Object.assign(s, { speed: 0, sprint: false, action: "none", at: 0, seconds: 0, block: false, armed, strike: undefined });
  const step = (dt: number) => {
    t += dt;
    if (s.speed) phase = advanceHumanGait(phase, s.speed, s.sprint, dt);
    if (s.seconds) s.at += dt;
    poseHuman(poser, {
      t, phase, at: s.action === "dead" ? s.at : s.seconds ? Math.min(1, s.at / s.seconds) : 0, move: (s.speed / SPEEDS.walk) * (s.sprint ? 1.45 : 1), action: s.action, block: s.block, armed: s.armed, style,
      two: secondHold(family as Any, s.action === "gather"), strikeAt: s.strike, plant: strideAmp(s.speed, s.sprint),
    } as Any, dt);
    skin.sync();
  };
  /** joints as they turn on their parents (four numbers each), the hips' place, and where the three things held hang from their joints (place and turn) */
  const WIDE = bones.length * 4 + 3 + 21, frame = (out: number[]) => {
    for (const b of bones) out.push(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    const h = skin.bones[0].position;
    out.push(h.x * scale, h.y * scale, h.z * scale);
    g.updateMatrixWorld(true);
    for (const [bone, thing] of [[RH, rig.sockets.gripR], [LH, rig.sockets.gripL], [LF, shield ? board : skin.holder("foreL")]] as [THREE.Bone, THREE.Object3D][]) {
      thing.updateWorldMatrix(true, false);
      m.multiplyMatrices(inv.copy(bone.matrixWorld).invert(), thing.matrixWorld).decompose(p, q, z);
      out.push(p.x * scale, p.y * scale, p.z * scale, q.x, q.y, q.z, q.w);
    }
  };
  const turns = [...bones.map((_, i) => i * 4), ...[0, 1, 2].map((i) => bones.length * 4 + 3 + i * 7 + 3)], a = new THREE.Quaternion(), b = new THREE.Quaternion();
  /** frame `x` moved `k` of the way to frame `y`, number by number, turns the short way round */
  const mix = (d: Float32Array, x: number, from: Float32Array, y: number, k: number) => {
    const X = x * WIDE, Y = y * WIDE, turning = new Set(turns.flatMap((i) => [i, i + 1, i + 2, i + 3]));
    for (let i = 0; i < WIDE; i++) if (!turning.has(i)) d[X + i] += (from[Y + i] - d[X + i]) * k;
    for (const i of turns) { a.fromArray(d, X + i); b.fromArray(from, Y + i); a.slerp(b, k).toArray(d, X + i); }
  };
  const keep = (name: string, d: Float32Array, clip: Omit<Clip, "name" | "frames">) => {
    // neighbours on the same side of the sphere, so that they can be mixed number by number
    for (const i of turns) for (let f = 1; f * WIDE < d.length; f++) { let dot = 0; for (let c = 0; c < 4; c++) dot += d[f * WIDE + i + c] * d[(f - 1) * WIDE + i + c]; if (dot < 0) for (let c = 0; c < 4; c++) d[f * WIDE + i + c] *= -1; }
    raw.put(name, d);
    list.push({ name, frames: d.length / WIDE, ...clip });
  };
  const rest = (n = 90) => { calm(); for (let i = 0; i < n; i++) step(1 / 60); };

  /** something held: `seconds` of it, its end mixed into its beginning */
  const held = (name: string, seconds: number, set: object) => {
    rest(); Object.assign(s, set); for (let i = 0; i < 90; i++) step(1 / 60);
    const fps = 15, over = Math.round(fps * Math.min(1.5, seconds / 2)), n = Math.round(seconds * fps), out: number[] = [];
    for (let i = 0; i < n + over; i++) { frame(out); for (let k = 0; k < 4; k++) step(1 / 60); }
    const d = Float32Array.from(out), loop = d.slice(0, (n + 1) * WIDE);
    for (let i = 0; i < over; i++) { const k = i / over; mix(loop, i, d, n + i, 1 - k * k * (3 - 2 * k)); }
    loop.copyWithin(n * WIDE, 0, WIDE);
    keep(name, loop, { loop: true, fps, seconds });
  };
  /** one double step, from the moment the left foot is ahead, whatever the speed: so any two can be mixed */
  const gait = (name: string, speed: number, sprint: boolean) => {
    const seconds = 2 / gaitCadence(speed, sprint), n = Math.round(seconds * 40), dt = seconds / n, out: number[] = [];
    rest(30); Object.assign(s, { speed, sprint }); phase = 0;
    for (let i = 0; i < n * 5; i++) step(dt);
    for (let i = 0; i <= n; i++) { frame(out); step(dt); }
    const d = Float32Array.from(out), was = d.slice();
    // breathing goes on at its own pace: the little that is left over is shared out along the way
    for (const i of turns) { a.fromArray(was, n * WIDE + i).invert().premultiply(b.fromArray(was, i)); for (let f = 0; f <= n; f++) { q.identity().slerp(a, f / n).multiply(b.fromArray(was, f * WIDE + i)).toArray(d, f * WIDE + i); } }
    for (let i = 0, set = new Set(turns.flatMap((x) => [x, x + 1, x + 2, x + 3])); i < WIDE; i++) if (!set.has(i)) for (let f = 0; f <= n; f++) d[f * WIDE + i] += (was[i] - was[n * WIDE + i]) * (f / n);
    keep(name, d, { loop: true, fps: n / seconds, seconds, speed });
  };
  /** one action from standing, or out of the one before it, and a little of the way back */
  const once = (name: string, action: string, seconds: number, set: Any = {}) => {
    if (!set.after) rest();
    const out: number[] = [], n = Math.round(seconds * 60), tail = action === "dead" ? 0 : 12;
    Object.assign(s, { action, seconds, at: 0, ...set });
    if (action === "dead") s.seconds = 99;
    for (let i = 0; i <= n; i++) { frame(out); step(1 / 60); }
    calm();
    for (let i = 0; i < tail; i++) { frame(out); step(1 / 60); }
    keep(name, Float32Array.from(out), { loop: false, fps: 60, seconds, strike: set.strike });
  };
  const hit = (n: string) => hitWindow(n, true).at;

  held("idle", armed || shield ? 8 : 10, {});
  for (const [name, speed, sprint] of GAITS) gait(name, speed, sprint);
  held("guard", 3, { block: true });
  // a string of blows: each begins where the one before it ended
  once("light1", "light1", hold === "bow" ? 0.6 : 0.44, { strike: hit("light1") });
  once("light2", "light2", 0.44, { strike: hit("light2"), after: true });
  once("light3", "light3", 0.52, { strike: hit("light3"), after: true });
  once("heavy", "heavy", 0.66, { strike: hit("heavy") });
  held("charge", 1.2, { action: "charge", seconds: 99 });
  once("hurt", "hurt", 0.35);
  once("dodge", "dodge", 0.5);
  once("dead", "dead", 2);
  if (hold === "bare") once("gather", "gather", 1.1, { armed: false });
  if (hold === "pick") once("mine", "heavy", 0.7, { strike: hit("gather.mine") });
  if (hold === "axe") once("fell", "gather", 0.7, { strike: hit("gather.mine") });
  if (hold === "staff" || hold === "bare") once("cast", "cast", 0.5, { strike: hit("cast") });
  skin.ride = true;
  held("ride", 6, {});
  const id = `moves_${who}_${hold}${shield ? "_shield" : ""}`, size = await raw.save(id, { who, hold, shield, wide: WIDE, bones: bones.length, butt: skin.butt * scale, clips: list });
  return `${id}: ${list.length} clips, ${size}`;
}

// --------------------------------------------------------------------------------------------------------- held things

/** Everything that lies in a hand, as the browser game shows it above Low: `plain` shapes have a colour and a shine at every point, the others a picture. */
async function held() {
  const ids = Object.values(PLAY_ITEMS as Any).filter((d: Any) => (d.slot === "main" && d.id !== "wpn_fists") || d.moveset === "shield").map((d: Any) => d.id as string), models = new Map<string, THREE.Object3D>(), steel = new Map<string, Any>();
  for (const id of ids) {
    // the Stump Shield is the wooden one of weapons.ts (WOODEN), which is not handed out
    const file = resolveWeapons01Held({ id }), own: Any = file ? { url: weapons01Url(file.file), ...file.fit } : id === "arm_stump_shield" ? { url: "/models/shared_shield_round_wood.glb", rot: [0, 0, 0], at: [0, -0.28, 0.012], scale: 0.7 } : GLB_HELD[id];
    if (!own) { models.set(id, weaponModel(id)); continue; }
    const body = (await loadGobkit(own.url)).scene.clone(true), out = new THREE.Group();
    body.rotation.set(own.rot[0], own.rot[1], own.rot[2]); body.scale.setScalar(own.scale); body.position.set(own.at[0], own.at[1], own.at[2]);
    models.set(id, out.add(body)); steel.set(id, weapons01Steel(own.url));
  }
  models.set("arrow", (await loadGobkit("/models/shared_weapon_arrow_plain.glb")).scene.clone(true)); // tip at the origin, flying to +Z
  // the painted ones take the place of their stand-ins once they are loaded: until nothing has changed for three seconds
  const state = () => [...models.values()].map((m) => { let k = ""; m.traverse((o) => (k += o.uuid[0] + o.uuid[1] + o.uuid[2] + o.uuid[3])); return k; }).join();
  for (let was = state(), calm = 0; calm < 12; ) { await new Promise((r) => setTimeout(r, 250)); const now = state(); calm = now === was ? calm + 1 : 0; was = now; }
  const raw = new Raw(), list: Any = {}, gl = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: false }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  /** a picture as numbers of its own kind, `code` having the last word on them */
  const paint = async (name: string, size: number, maps: Record<string, Any>, code: string) => {
    gl.setSize(size, size, false);
    const none = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); none.needsUpdate = true;
    const uniforms = Object.fromEntries(Object.entries(maps).map(([k, v]) => [k, { value: v ?? none }]));
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, depthTest: false, vertexShader: "varying vec2 at; void main() { at = vec2(uv.x, 1.0 - uv.y); gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: Object.keys(maps).map((k) => `uniform sampler2D ${k};`).join("") + "varying vec2 at; vec3 painted(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); } void main() { " + code + " }" }));
    gl.render(new THREE.Scene().add(quad), cam);
    const blob: Blob = await new Promise((r) => gl.domElement.toBlob((b) => r(b!), "image/webp", 0.92));
    const res = await fetch("/__save/" + name + ".webp", { method: "POST", body: blob }); if (!res.ok) throw new Error(name + " not saved");
  };
  for (const [id, model] of models) {
    model.updateMatrixWorld(true);
    const parts: Any[] = [], meshes: THREE.Mesh[] = [];
    model.traverse((o: Any) => { if (o.isMesh) meshes.push(o); });
    if (!meshes.length) throw new Error(id + " is nothing");
    for (const [k, m] of meshes.entries()) {
      const g = m.geometry, mat = m.material as Any, key = `${id}/${k}`, n = g.attributes.position.count, turn = new THREE.Matrix3().getNormalMatrix(m.matrixWorld), v = new THREE.Vector3(), at = new Float32Array(n * 3), up = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(g.attributes.position as Any, i).applyMatrix4(m.matrixWorld).toArray(at, i * 3); v.fromBufferAttribute(g.attributes.normal as Any, i).applyMatrix3(turn).normalize().toArray(up, i * 3); }
      raw.put(key + "/at", at); raw.put(key + "/normal", up);
      raw.put(key + "/face", Int32Array.from(g.index ? g.index.array : { length: n }, (x: Any, i) => (g.index ? x : i)));
      if (mat.map) {
        if (parts.some((p) => p.map)) throw new Error(id + " has two pictures");
        raw.put(key + "/uv", Float32Array.from({ length: n * 2 }, (_, i) => g.attributes.uv.getComponent(i >> 1, i & 1)));
        const size = Math.min(1024, mat.map.image.width), s = steel.get(id), tone = `vec4 c = texture2D(map, at); c.rgb *= vec3(${mat.color.toArray().map((x: number) => x.toFixed(4))}); ` + (s ? `float high = max(c.r, max(c.g, c.b)), blue = (c.b - c.r) / max(high, 0.001), steel = smoothstep(0.05, 0.2, blue) * (1.0 - smoothstep(${s.cold.toFixed(2)}, ${(s.cold + 0.1).toFixed(2)}, blue)) * smoothstep(0.004, 0.016, high); ` : "float steel = 0.0; ");
        await paint(id + "_base", size, { map: mat.map }, tone + `c.rgb = mix(c.rgb, min(vec3(0.7), dot(c.rgb, vec3(0.3, 0.59, 0.11)) * ${(s?.light ?? 1).toFixed(2)} * vec3(1.03, 1.0, 0.95)), steel); gl_FragColor = vec4(painted(c.rgb), 1.0);`);
        const shine = !!(s || mat.roughnessMap || mat.metalnessMap || mat.aoMap);
        if (shine) await paint(id + "_orm", size, { map: mat.map, r: mat.roughnessMap, m: mat.metalnessMap, o: mat.aoMap }, tone + `gl_FragColor = vec4(texture2D(o, at).r, mix(texture2D(r, at).g * ${mat.roughness.toFixed(3)}, 0.42, steel), mix(texture2D(m, at).b * ${mat.metalness.toFixed(3)}, 0.85, steel), 1.0);`);
        if (mat.normalMap) await paint(id + "_normal", size, { n: mat.normalMap }, "gl_FragColor = vec4(texture2D(n, at).rgb, 1.0);");
        parts.push({ map: true, shine, normal: !!mat.normalMap, rough: mat.roughness, metal: mat.metalness, glow: mat.emissiveMap ? mat.emissiveIntensity : 0 });
      } else {
        const c = g.attributes.color, col = new Float32Array(n * 3), p = g.attributes.pbr, k3 = new THREE.Color(), glows = !!mat.emissive && mat.emissive.getHex() !== 0 && mat.emissiveIntensity > 0;
        for (let i = 0; i < n; i++) { k3.copy(mat.vertexColors && c ? v.fromBufferAttribute(c as Any, i) && k3.setRGB(v.x, v.y, v.z) : mat.color); if (mat.vertexColors && c) k3.multiply(mat.color); k3.convertLinearToSRGB().toArray(col, i * 3); }
        raw.put(key + "/colour", col);
        raw.put(key + "/metal", Uint8Array.from({ length: n }, (_, i) => ((p ? p.getY(i) : (mat.metalness ?? 0)) > 0.4 ? 1 : 0)));
        parts.push({ map: false, string: /^bowstring$|_Material_0$/.test(mat.name) && (PLAY_ITEMS as Any)[id]?.family === "bow", glow: glows ? mat.emissiveIntensity : 0, light: glows ? mat.emissive.clone().convertLinearToSRGB().toArray() : [0, 0, 0] });
      }
    }
    list[id] = parts;
  }
  return `held: ${models.size} things, ${Object.values(list).filter((p: Any) => p.some((x: Any) => x.map)).length} painted, ${await raw.save("held", { things: list })}`;
}

const pairs = PEOPLE.flatMap((who) => Object.keys(HOLDS).flatMap((h) => (h === "bow" ? [[who, h, false]] : [[who, h, false], [who, h, true]]) as [PersonId, string, boolean][]));
const jobs: Record<string, () => Promise<string>> = {
  ...Object.fromEntries(PEOPLE.map((w) => ["person_" + w, () => person(w)])),
  ...Object.fromEntries(LETTERS.map((l) => ["suit_" + l, () => suit(l)])),
  ...Object.fromEntries(pairs.map(([w, h, s]) => [`moves_${w}_${h}${s ? "_shield" : ""}`, () => moves(w, h, s)])),
  held,
  colours: async () => {
    const lin = (hex: number) => new THREE.Color(hex).toArray();
    return new Raw().save("colours", {
      skins: SKINS.map(lin), strands: __STRANDS.map(lin), hairs: HAIRS.length, coats: COATS.map(lin), hair_grey: __HAIR_GREY, cast: CAST, body: BODY, cut: cutFor(none), suits: SUITS,
    });
  },
};
(window as Any).people = { ready: true, list: () => Object.keys(jobs), make: (id: string) => jobs[id]() };
