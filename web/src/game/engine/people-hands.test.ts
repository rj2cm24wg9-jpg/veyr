import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { CAST, PEOPLE, type PersonId } from "../cast.ts";
import { PLAY_ITEMS } from "../data/items.ts";
import { lookToHuman, type Look } from "../look.ts";
import { LONGSWORD_URL } from "../play/boss-arms.ts";
import { COOKIE_PICK_URL } from "../play/cookie-gifts.ts";
import { HEARTWOOD_HATCHET_URL } from "../play/heartwood-hatchet.ts";
import { HOME_AXE_URL, HOME_SPEAR_URL } from "../play/home-arms.ts";
import { CROWNBREAKER_URL } from "../play/king-arms.ts";
import { heldModels, secondHold, weaponModel } from "../play/weapons.ts";
import { FirstPerson } from "./firstPerson.ts";
import { cutFor, SUITS } from "./people-cut.ts";
import { readPeopleFile, type PeopleFile } from "./people-files.ts";
import { HandKit, ROUND, armCut, hafts } from "./people-hands.ts";
import { Dressed, pointsOf } from "./people.ts";
import { buildRealisticHuman } from "./rig.ts";
import { resolveWeapons01Held } from "./weapons01.ts";

type Fetched = ConstructorParameters<typeof HandKit>[0];
type Points = Fetched["body"]["body"];
heldModels.hammer = false; // its file is fetched, and there is no server here

const files = new Map<string, Promise<PeopleFile>>();
const read = (kind: string, id: string, light: boolean) => {
  const name = `shared_${kind}_${id}_a${light ? "_lod1" : ""}.glb`;
  return files.get(name) ?? files.set(name, readPeopleFile(name)).get(name)!;
};
const four = (a: ArrayLike<number>, n: number) => { const out = new Int16Array(n * 4), step = a.length / n; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[i * 4 + c] = a[i * step + c]; return out; };
/** What fetchPerson answers in the browser, from the same files. */
async function person(who: PersonId, code: string, light = false): Promise<Fetched> {
  const part = (f: PeopleFile, name?: string): Points => {
    const p = name ? f.parts.find((x) => x.name === name)! : f.parts[0], four8 = (a: Uint8Array, share = false) => new THREE.BufferAttribute(Uint8Array.from(a), 4, share);
    return {
      name: p.name, material: new THREE.MeshStandardMaterial(), index: p.index, section: p.section, worn: new Map(), cuts: new Map(),
      position: four(p.position, p.count), fits: p.shifts.map((s) => four(s, p.count)), shared: { normal: new THREE.BufferAttribute(Int8Array.from(p.normal), p.normal.length / p.count, true), skinIndex: four8(p.joints), skinWeight: four8(p.weights, true) },
    };
  };
  const plan = cutFor(code), f = await read("player", who, light), worn = await Promise.all(plan.suits.map(async (s) => part(await read("armour", s.id, light))));
  const frame = { names: f.joints, parent: f.parent, at: f.at.map((p) => new THREE.Vector3().fromArray(p)), inverses: f.inverse.map((m) => new THREE.Matrix4().fromArray(m)), height: 1.8, heel: 0.1, toe: 0.1 };
  return { who, code, light, plan, worn, body: { frame, body: part(f, "body"), hair: part(f, "hair") } } as Fetched;
}

async function shipped(file: string) {
  const b = readFileSync(new URL("../../../public/models/" + file, import.meta.url)), loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: "KHR_texture_basisu", loadTexture: async () => new THREE.Texture() }) as never);
  return (await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, "")).scene;
}
/** What Game.ts puts in the hand. */
async function weapon(id: string) {
  const def = resolveWeapons01Held(PLAY_ITEMS[id]);
  if (!def) return weaponModel(id);
  const body = await shipped(def.file);
  body.rotation.set(...def.fit.rot);
  body.scale.setScalar(def.fit.scale);
  body.position.set(...def.fit.at);
  return new THREE.Group().add(body);
}

type Inside = { kit: HandKit; left: THREE.Group; right: THREE.Group; weapon: THREE.Group; scene: THREE.Scene; camera: THREE.PerspectiveCamera };
const inside = (h: FirstPerson) => h as unknown as Inside;
const wide = 16 / 9, look = (who: PersonId) => CAST[who] as Look;
function move(h: FirstPerson, family: string, action: string, at: number, more: { block?: boolean; pull?: number; aspect?: number; mining?: boolean; steps?: number } = {}) {
  const p = { action, at, dur: 1, hitAt: 0.45, phase: 0, blocking: !!more.block, blockT: 1, holding: more.pull !== undefined, holdT: (more.pull ?? 0) * 0.35, sprint: false };
  for (let i = 0; i < (more.steps ?? 40); i++) h.pose(p as never, family as never, 0.05, 0, more.aspect ?? wide, 0, false, !!more.mining);
  inside(h).scene.updateMatrixWorld(true);
}
const ARM = 18, bone = (kit: HandKit, side: 0 | 1, n: number) => new THREE.Vector3().setFromMatrixPosition(kit.skeleton.bones[side * ARM + n].matrixWorld);

/** How far palm and fingers are from the haft they hold: the thing cut across at the hand, against the nearest places on what is drawn. */
function gaps(kit: HandKit, side: 0 | 1, held: THREE.Object3D) {
  // the haft runs along the weapon's y
  const back = held.matrixWorld.clone().invert(), at = (n: number) => bone(kit, side, n).applyMatrix4(back), y = (at(6).y + at(9).y + at(12).y + at(15).y) / 4;
  const cut: number[][] = [], c = [0, 1, 2].map(() => new THREE.Vector3()), m = new THREE.Matrix4();
  held.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const p = mesh.geometry.attributes.position, ix = mesh.geometry.index;
    m.multiplyMatrices(back, mesh.matrixWorld);
    for (let t = 0; t < (ix?.count ?? p.count); t += 3) {
      c.forEach((v, i) => v.fromBufferAttribute(p, ix ? ix.getX(t + i) : t + i).applyMatrix4(m));
      for (let i = 0; i < 3; i++) { const a = c[i], b = c[(i + 1) % 3]; if ((a.y - y) * (b.y - y) < 0) { const k = (y - a.y) / (b.y - a.y); cut.push([a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k]); } }
    }
  });
  assert.ok(cut.length, "there is a haft where the hand is");
  const mid = (k: number) => (Math.min(...cut.map((p) => p[k])) + Math.max(...cut.map((p) => p[k]))) / 2, x = mid(0), z = mid(1), r = cut.reduce((s, p) => s + Math.hypot(p[0] - x, p[1] - z), 0) / cut.length;
  // the palm, the four fingers, the thumb; every triangle is dotted, for the light hands have few corners
  const near = Array(6).fill(Infinity), v = new THREE.Vector3();
  for (const mesh of kit.root.children as THREE.SkinnedMesh[]) {
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes, index = mesh.geometry.index!, at: THREE.Vector3[] = [], part: number[] = [];
    for (let i = 0; i < position.count; i++) {
      let j = 0;
      for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, j)) j = k;
      const joint = skinIndex.getComponent(i, j) - side * ARM;
      part.push(joint < 2 || joint >= ARM ? -1 : joint === 2 ? 0 : joint < 6 ? 5 : Math.floor((joint - 3) / 3));
      at.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(back));
    }
    for (let t = 0; t < index.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(t + k));
      if (part[a] < 0 && part[b] < 0 && part[c] < 0) continue;
      const n = Math.max(1, Math.ceil(Math.max(at[a].distanceTo(at[b]), at[b].distanceTo(at[c]), at[c].distanceTo(at[a])) / 0.004));
      for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) {
        const k = n - i - j, of = part[k >= i && k >= j ? a : i >= j ? b : c];
        if (of < 0) continue;
        v.copy(at[a]).multiplyScalar(k / n).addScaledVector(at[b], i / n).addScaledVector(at[c], j / n);
        near[of] = Math.min(near[of], Math.hypot(v.x - x, v.z - z) - r);
      }
    }
  }
  return near;
}

const armed = Object.values(PLAY_ITEMS).filter((d) => d.kind === "weapon" && d.id !== "wpn_fists");
const MOVES: [string, number, object?][] = [["none", 0], ["none", 0, { block: true }], ["light1", 0.2], ["light1", 0.45], ["light2", 0.45], ["heavy", 0.3], ["heavy", 0.5], ["gather", 0.45, { mining: true }]];

test("every weapon and tool is held: palm, fingers and thumb within 1.5 cm of the haft, elbows below and at rest out of sight, joints as they bend", async () => {
  // the biggest and the smallest hands bare, and a pair in gauntlets; the light ones are those of phones
  for (const light of [false, true]) for (const [who, code] of [["hallam", "-----"], ["isolde", "-----"], ["corin", "--s--"]] as const) await holds(who, code, light);
});
async function holds(who: PersonId, code: string, light: boolean) {
  const hands = new FirstPerson(lookToHuman(look(who))), kit = new HandKit(await person(who, code, light), look(who));
  hands.wear(kit);
  const two = new Set<string>(), wrong: string[] = [];
  for (const def of armed) {
    const main = await weapon(def.id), bow = def.family === "bow";
    hands.equip(main, null, bow);
    for (const [action, at, more] of bow ? [["none", 0], ["none", 0, { pull: 1 }]] as typeof MOVES : MOVES) {
      move(hands, def.family, action, at, more);
      const say = `${def.id} ${action} ${at} ${JSON.stringify(more ?? {})}`, i = inside(hands), held = i.weapon.children[0];
      const both = !bow && kit.arms[0].holding === "haft";
      if (both) two.add(def.family);
      if (both && action === "none" && !more && bone(kit, 0, 1).project(i.camera).y > -1.1) wrong.push(`${say} the second elbow is in the picture`);
      for (const side of (bow ? [0] : both ? [0, 1] : [1]) as (0 | 1)[]) {
        const near = gaps(kit, side, i.weapon);
        assert.ok(held);
        near.forEach((g, n) => { if (Math.abs(g) > 0.015) wrong.push(`${say} ${side ? "right" : "left"} ${["palm", "index", "middle", "ring", "little", "thumb"][n]} ${(g * 100).toFixed(1)} cm`); });
      }
      for (const side of [0, 1] as const) {
        const elbow = bone(kit, side, 1), wrist = bone(kit, side, 2);
        if (elbow.y > wrist.y + 0.01) wrong.push(`${say} ${side ? "right" : "left"} elbow ${(elbow.y - wrist.y).toFixed(3)} above the hand`);
        const { q } = kit.arms[side].joints;
        for (let f = 1; f < 5; f++) for (let n = 0; n < 3; n++) {
          const bend = n ? q[f * 3 + n].angleTo(q[f * 3 + n - 1]) : q[f * 3].angleTo(new THREE.Quaternion());
          if (bend > [1.75, 2, 1.5][n]) wrong.push(`${say} finger ${f} joint ${n} bent ${bend.toFixed(2)}`);
        }
      }
      for (const b of kit.skeleton.bones) assert.ok(b.matrixWorld.elements.every(Number.isFinite), say);
    }
  }
  assert.deepEqual([...two].sort(), ["axe", "greatsword", "mace", "pick", "spear", "staff"]);
  assert.deepEqual(wrong, [], `${who} ${code}${light ? " light" : ""}`);
  hands.dispose();
}

test("a kit frees all it made and nothing it borrowed, and wearing another lets the first go", async () => {
  const hands = new FirstPerson(lookToHuman(look("edric"))), scene = inside(hands).scene, before = scene.children.length;
  const from = await person("edric", "sssss");
  let made = 0, freed = 0;
  for (const p of [from.body.body, ...from.worn]) p.material.addEventListener("dispose", () => assert.fail("the shared material was thrown away"));
  const watched = () => {
    const kit = new HandKit(from, look("edric"));
    for (const m of kit.root.children as THREE.Mesh[]) for (const x of [m.geometry, m.material as THREE.Material]) { made++; x.addEventListener("dispose", () => freed++); }
    return kit;
  };
  for (let i = 0; i < 3; i++) {
    hands.wear(watched());
    move(hands, "fists", "none", 0, { steps: 2 });
    assert.equal(scene.children.length, before + 1, "one kit at a time");
    assert.equal(inside(hands).right.children.length, 2, "and one place for a ring");
  }
  assert.equal(made - freed, made / 3);
  hands.dispose();
  assert.equal(freed, made);
});

test("the arms seen from inside are the ones others see, drawn in under gauntlet and sleeve", async () => {
  const at = (m: THREE.Mesh) => { const { data } = m.geometry.attributes.position as THREE.InterleavedBufferAttribute; return Array.from({ length: data.count }, (_, i) => data.array.slice(i * data.stride, i * data.stride + 3).join()); };
  const line = new THREE.Line3(), near = new THREE.Vector3();
  for (const light of [false, true]) for (const who of PEOPLE) for (const s of Object.keys(SUITS)) for (const code of [s.repeat(5), `-${s}---`, `--${s}--`]) {
    const all = await person(who, code, light), rig = buildRealisticHuman(lookToHuman(look(who))), { frame, body: own } = all.body;
    const body = new Dressed(rig, who, light, all.body.frame).wear(look(who), all), kit = new HandKit(all, look(who)), say = `${who} ${code}${light ? " light" : ""}`;
    const seen = new Set<string>();
    body.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) for (const p of at(o as THREE.Mesh)) seen.add(p); });
    // Only a shirt that a suit's own sleeve covers may lie elsewhere, and only nearer to the arm: these are stretched and bent more than anyone's in the world.
    const cut = armCut(all.plan), shirt = (section: number) => (section === 11 || section === 12) && cut.suits.some((x) => x.includes(section)), lie = pointsOf(all).body, order = new Set<number>();
    for (let t = 0; t < own.index.length; t += 3) if (cut.body.includes(own.section[own.index[t]])) for (let c = 0; c < 3; c++) order.add(own.index[t + c]);
    const unit = Math.cbrt(Math.abs(frame.inverses[0].determinant())), joint = (name: string) => frame.at[frame.names.indexOf(name)];
    const out = (p: THREE.Vector3) => { const S = p.x < 0 ? "Right" : "Left"; return Math.min(...[["Arm", "ForeArm"], ["ForeArm", "Hand"]].map(([a, b]) => line.set(joint(S + a), joint(S + b)).closestPointToPoint(p, true, near).distanceTo(p))); };
    for (const m of kit.root.children as THREE.Mesh[]) {
      const drawn = at(m), from = m.name === "own-hands:body" ? [...order] : [];
      if (from.length) assert.equal(drawn.length, from.length, say);
      let other = 0, further = 0, thin = 0;
      drawn.forEach((p, n) => {
        if (!from.length || !shirt(own.section[from[n]])) { if (!seen.has(p)) other++; return; }
        const [here, there] = [p.split(",").map(Number), lie.subarray(from[n] * 4, from[n] * 4 + 3)].map((q) => out(new THREE.Vector3().fromArray(q).multiplyScalar(unit)));
        if (here > there * 0.8 + 0.0005) further++;
        if (here < there * 0.6 - 0.0005) thin++;
      });
      assert.equal(other, 0, `${say}: ${other} points of ${m.name} lie elsewhere on the body`);
      assert.equal(further, 0, `${say}: ${further} points of the shirt are not drawn in`);
      assert.equal(thin, 0, `${say}: ${thin} points of the shirt are drawn in too far`);
    }
    kit.dispose();
    body.dispose();
  }
});

/** The files that players off Low see in place of the small versions weapons.ts builds, hung as held-look.ts hangs them. */
const PAINTED: Record<string, string> = { wpn_heartwood_axe: HEARTWOOD_HATCHET_URL, wpn_cookie_pick: COOKIE_PICK_URL, wpn_crownbreaker_axe: CROWNBREAKER_URL, wpn_finlay_longsword: LONGSWORD_URL, wpn_home_forged_axe: HOME_AXE_URL, wpn_home_tongspear: HOME_SPEAR_URL };
async function painted(id: string) {
  const small = weaponModel(id).children[0] as THREE.Mesh, body = await shipped(PAINTED[id].replace("/models/", ""));
  // both stand on their foot, which the small one has already been let down by the height of the grip
  small.geometry.computeBoundingBox();
  body.position.y = small.geometry.boundingBox!.min.y;
  body.rotation.y = small.rotation.y;
  return new THREE.Group().add(body);
}

test("where others see a second hand take hold, there is haft to hold, on every weapon and tool", async () => {
  let n = 0;
  const wrong: string[] = [];
  for (const { id, family } of Object.values(PLAY_ITEMS)) {
    const h = secondHold(family, true);
    if (h === undefined) continue;
    for (const model of [await weapon(id), ...(PAINTED[id] ? [await painted(id)] : [])]) {
      const [first, ...cut] = hafts(new THREE.Group().add(model).children[0], [0, h - 0.03, h, h + 0.03]);
      // whichever way across, no broader than a fist closes round, or than the haft already is in the first hand: no blade, no head
      if (!first || !cut.every((c) => c && c.wide! < Math.max(0.075, first.wide!))) wrong.push(`${id}: ${cut.map((c) => c?.wide!.toFixed(3))}`);
      n++;
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(n > 31, `${n} looked at`);
});

test("the first shield has a whole back for the one who carries it, and only that one", async () => {
  const hands = new FirstPerson(lookToHuman(look("hallam"))), kit = new HandKit(await person("hallam", "-----"), look("hallam")), box = new THREE.Box3();
  hands.wear(kit);
  const board = (name: string) => {
    // the size of the shipped file, hung as Game.ts hangs it
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.14).translate(0, 0.4, 0)), model = new THREE.Group().add(face);
    face.scale.setScalar(0.7);
    face.position.y = -0.28;
    model.name = name;
    return model;
  };
  const backs = () => { const found: THREE.Mesh[] = []; inside(hands).scene.traverse((o) => { if (o.name === "shield-back") found.push(o as THREE.Mesh); }); return found; };
  const take = (off: THREE.Object3D | null) => { hands.equip(null, off, false); move(hands, "sword", "none", 0, { steps: 2 }); return backs(); };
  assert.equal(take(board("")).length, 0);
  const first = take(board(ROUND));
  assert.equal(first.length, 1);
  assert.equal(take(null).length, 0);
  const [again] = take(board(ROUND));
  assert.equal(again.geometry, first[0].geometry, "made once");
  // other gloves, the same shield: it keeps its one back and its place
  const shield = again.parent!, at = shield.position.clone();
  for (const code of ["sssss", "-----"]) {
    hands.wear(new HandKit(await person("hallam", code), look("hallam")));
    move(hands, "sword", "none", 0, { steps: 2 });
  }
  assert.equal(backs().length, 1, "one back, whatever is worn");
  assert.ok(shield.position.equals(at), "and the hand is as far from it as before");
  assert.ok(again.geometry.attributes.position.count / 3 < 300);
  const { min, max } = box.setFromBufferAttribute(again.geometry.attributes.position as THREE.BufferAttribute);
  assert.ok(Math.max(-min.x, max.x, -min.y, max.y) < 0.8 * 0.7 / 2, "inside the rim");
  assert.ok(max.z < 0, "behind the face, where the hand is");
  // the bar is in the fist
  const fist = bone(inside(hands).kit, 0, 2 + 6), bar = again.worldToLocal(fist.clone());
  assert.ok(bar.z < max.z + 0.02 && bar.z > min.z - 0.06 && Math.abs(bar.x) < 0.08 && Math.abs(bar.y) < 0.08, bar.toArray().map((x) => x.toFixed(3)).join());
  hands.dispose();
});

test("few draws and few triangles, whoever wears whatever", async () => {
  for (const light of [false, true]) for (const who of PEOPLE) for (const s of ["-", ...Object.keys(SUITS)]) for (const code of [s.repeat(5), `-${s}l--`]) {
    const kit = new HandKit(await person(who, code, light), look(who)), n = kit.root.children.length;
    assert.ok(n > 0 && n <= 3, `${who} ${code}: ${n} draws, where the sculpted hands were four`);
    const triangles = (kit.root.children as THREE.Mesh[]).reduce((sum, m) => sum + m.geometry.index!.count / 3, 0);
    if (light) assert.ok(triangles < 6000, `${who} ${code}: ${triangles} triangles on Low`);
    kit.dispose();
  }
});
