/** The hero: both bodies, what can be put on them, the first-person arms, and everything held or worn. */
import * as THREE from "three";
import { weldRaw, weld, type Action, type Piece, type Rigged, type Subject, type Welded } from "./record.ts";
import { FINGERS, save, shots, type Maker } from "./page.ts";
import { ARMOUR_STYLES, ARM_COL, Poser, buildHuman, buildRealisticHuman, poseHuman } from "/src/game/engine/rig.ts";
import { COATS, HAIRS, SKINS, lookToHuman } from "/src/game/look.ts";
import { REAL_SKIN_URL, RealSkin } from "/src/game/engine/realskin.ts";
import { clone as cloneSkinnedModel } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadModel } from "/src/game/engine/models.ts";
import { loadGobkit } from "/src/game/play/gobkit.ts";
import { hitWindow, loadClips } from "/src/game/engine/anim/markers.ts";
import { advanceHumanGait, strideAmp } from "/src/game/engine/procedural-locomotion.ts";
import { heroGuard } from "/src/game/combat/hero-guard.ts";
import { GUARD_BREAK_STAGGER } from "/src/game/systems/combat/riposte.ts";
import { FirstPerson } from "/src/game/engine/firstPerson.ts";
import { PLAY_ITEMS } from "/src/game/data/items.ts";
import { RIDER_HIP } from "/src/game/data/steed.ts";
import { heldModels, weaponModel } from "/src/game/play/weapons.ts";
import { resolveWeapons01Held, weapons01Url } from "/src/game/engine/weapons01.ts";
import { meshy18Url, resolveMeshy18Held } from "/src/game/engine/meshy18.ts";
import { WORN_TRINKETS, trinketMesh } from "/src/game/play/worn-trinket.ts";

type Any = any;
const SLOTS = ["head", "chest", "hands", "legs", "feet"] as const;
const WALK = 4.2, SPRINT = 6.4;
const plain = { body: 1, skin: 1, hair: 1, hairColor: 1, coat: 0, beard: 0 };
const cloneScene = async () => { const t = await loadGobkit(REAL_SKIN_URL); return cloneSkinnedModel(t.scene) as THREE.Object3D; };

/** Everything the player's hero does, asked for with the same numbers the game asks with. */
function heroActions(rig: Any, poser: Any, after: () => void): Action[] {
  let t = 0, phase = 0;
  const s: Any = {};
  const zero = () => Object.assign(s, { sp: 0, sprint: false, action: "none", at: 0, dur: 0, hitAt: undefined, block: false, armed: false, style: undefined, ride: false });
  const step = (dt: number) => {
    t += dt;
    phase = advanceHumanGait(phase, s.sp, s.sprint, dt);
    if (s.dur) s.at += dt;
    poseHuman(poser, {
      t, move: (s.sp / WALK) * (s.sprint ? 1.45 : 1), phase, action: s.action, style: s.style, at: s.action === "dead" ? s.at : s.dur ? s.at / s.dur : 0, block: s.block, armed: s.armed, strikeAt: s.hitAt,
      plant: strideAmp(s.sp, s.sprint), lean: 0, bank: 0, brake: 0,
    } as Any, dt);
    if (s.ride) {
      // the shipped skin stands in the stirrups (it has no seat of its own): sat down here, hips where the saddle expects them
      const b = rig.bones, sway = Math.sin(t * 2.2) * 0.02;
      b.hips.position.y = RIDER_HIP + 0.05;
      b.hips.rotation.set(-0.06, 0, 0);
      b.spine.rotation.set(0.1 + sway, 0, 0);
      for (const [x, k] of [["L", 1], ["R", -1]] as const) {
        b["thigh" + x].rotation.set(-1.12, 0, 0.5 * k);
        b["shin" + x].rotation.set(1.05, 0, -0.18 * k);
        b["foot" + x].rotation.set(0.05, 0, 0);
        b["arm" + x].rotation.set(-0.62 + sway, 0, 0.1 * k);
        b["fore" + x].rotation.set(-0.85, 0, 0);
      }
    }
    after();
  };
  const calm = (armed: boolean, style?: string) => { zero(); s.armed = armed; s.style = style; for (let i = 0; i < 36; i++) step(1 / 30); };
  const loop = (name: string, o: Any, ref = 0): Action => ({
    name, loop: true, dur: 6, ref, period: () => (o.sp ? (2 * Math.PI) / advanceHumanGait(0, o.sp, !!o.sprint, 1) : undefined),
    begin: () => { calm(!!o.armed, o.style); phase = 0; Object.assign(s, o); }, step,
  });
  const once = (name: string, action: string, dur: number, hit?: number, o: Any = {}, meta: Any = {}): Action => ({
    name, dur, strike: hit === undefined ? undefined : hit * dur, meta, begin: () => { calm(o.armed ?? true, o.style); o.before?.(); Object.assign(s, { action, dur: o.over ?? dur, at: 0, hitAt: hit }); }, step,
  });
  const at = (x: string) => hitWindow(x, true).at;
  const swings = (tail: string, style?: string) => [
    once("attack_1" + tail, "light1", 0.38, at("light1"), { style }), once("attack_2" + tail, "light2", 0.38, at("light2"), { style }), once("attack_3" + tail, "light3", 0.5, at("light3"), { style }),
    once("attack_heavy" + tail, "heavy", 0.62, at("heavy"), { style }), loop("charge" + tail, { action: "charge", dur: 99, armed: true, style }),
  ];
  return [
    loop("idle", {}), loop("idle_armed", { armed: true }), loop("walk", { sp: WALK }, WALK), loop("run", { sp: SPRINT, sprint: true }, SPRINT), loop("block", { block: true, armed: true }),
    ...swings(""), ...swings("_bow", "bow"), ...swings("_staff", "staff"),
    once("cast", "cast", 0.5, at("cast")), once("mine", "heavy", 0.7, at("gather.mine")), once("gather", "gather", 0.62, at("gather.mine"), { armed: false }), once("gather_armed", "gather", 0.62, at("gather.mine")), once("revive", "gather", 1.1, at("gather.revive"), { armed: false }),
    once("dodge", "dodge", 0.46), once("hurt", "hurt", 0.35),
    once("guard_break", "hurt", GUARD_BREAK_STAGGER, undefined, { before: () => { s.block = true; for (let i = 0; i < 12; i++) step(1 / 30); s.block = false; } }),
    { name: "parry", dur: 0.6, begin: () => { calm(true); s.block = true; for (let i = 0; i < 12; i++) step(1 / 30); s.block = false; heroGuard.parries++; }, step },
    once("dead", "dead", 2, undefined, { over: 99 }), loop("talk", { action: "talk" }), loop("cheer", { action: "cheer" }), loop("hammer", { action: "hammer" }), loop("sweep", { action: "sweep" }), loop("ride", { ride: true }),
  ];
}

/** An empty node under `bone` that sits where `m` (in the world, now) says. */
function peg(name: string, bone: THREE.Object3D, m: THREE.Matrix4) {
  const o = new THREE.Object3D();
  o.name = name;
  bone.updateWorldMatrix(true, false);
  bone.matrixWorld.clone().invert().multiply(m).decompose(o.position, o.quaternion, o.scale);
  bone.add(o);
  return o;
}
const of = (o: THREE.Object3D, x = new THREE.Matrix4()) => { o.updateWorldMatrix(true, false); return o.matrixWorld.clone().multiply(x); };
const at = (p: [number, number, number], r: [number, number, number]) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1));
/** where the game puts things: grips, the shield on the forearm, the spare weapon across the back, trinkets on the bare bones */
function pegs(rig: Any, bone: (n: string) => THREE.Object3D, frame: (n: string) => THREE.Object3D) {
  rig.group.updateMatrixWorld(true);
  const h = rig.group.scale.x;
  return {
    hand_r: peg("socket_hand_r", bone("handR"), of(rig.sockets.gripR)), hand_l: peg("socket_hand_l", bone("handL"), of(rig.sockets.gripL)),
    shield: peg("socket_shield", bone("foreL"), of(frame("foreL"), at([0.06, 0.05, -0.1], [0, Math.PI / 2, 0]))),
    back: peg("socket_back", bone("chest"), of(rig.group, at([-0.18, 1.62, -0.22], [0, 0, -2.6]))),
    chest: peg("socket_chest", bone("chest"), of(frame("chest"))), belt: peg("socket_belt", bone("hips"), of(frame("hips"))), wrist: peg("socket_wrist", bone("handR"), of(frame("handR"))),
    ...(h ? {} : {}),
  };
}

/** The same skeleton under other nodes: a second build of the hero stands in for the first, bone for bone. */
function stand(rig: Rigged, root: THREE.Object3D): Rigged {
  const by = new Map<string, THREE.Object3D>();
  for (const o of rig.ref.keys()) if (o.name && !by.has(o.name)) by.set(o.name, o);
  const out: Rigged = { ...rig, byNode: new Map(rig.byNode), folded: new Map(rig.folded), ref: new Map(rig.ref) };
  root.traverse((o) => {
    const was = o.name ? by.get(o.name) : undefined;
    if (!was || !(o as THREE.Bone).isBone) return;
    out.ref.set(o, rig.ref.get(was)!);
    const i = rig.byNode.get(was), f = rig.folded.get(was);
    if (i !== undefined) out.byNode.set(o, i);
    if (f !== undefined) out.folded.set(o, f);
  });
  return out;
}

async function archer(look: Any, armour: Any = {}) {
  const rig: Any = buildRealisticHuman({ ...lookToHuman(look, armour), keepArmour: true }), skin: Any = new RealSkin(rig, await cloneScene());
  const poser = new Poser(rig);
  return { rig, skin, poser, body: skinOf(skin) };
}
const skinOf = (skin: Any) => { let f: Any = null; skin.root.traverse((o: Any) => { if (o.isSkinnedMesh && o !== skin.armour && !f) f = o; }); return f as THREE.SkinnedMesh; };

async function heroArcher(): Promise<Subject> {
  const { rig, skin, poser, body } = await archer(plain);
  const root = new THREE.Group().add(rig.group);
  const actions = heroActions(rig, poser, () => skin.sync());
  actions[0].begin!();
  const near = (n: string) => skin.anchors.get(n).meshy as THREE.Object3D;
  const sockets = pegs(rig, near, (n) => skin.holder(n));
  const worn: [string, Any][] = [];
  for (const style of ARMOUR_STYLES) for (const slot of SLOTS) worn.push([style + "_" + slot, await archer(plain, { [slot]: style })]);
  return {
    id: "hero_archer", root, actions, height: 1.8, fold: FINGERS, atlas: 1024, sockets, skip: (m) => m !== body, meta: { group: "hero", body: "archer", limit: 9000 },
    pieces: (rec, own) => {
      const base = weldRaw(rec, [body], {}).pos, out: Record<string, Piece> = {};
      for (const [name, w] of worn) {
        if (!w.skin.armour) continue;
        const as = stand(rec, w.rig.group), drawn = weldRaw(as, [w.body], {}).pos, index: number[] = [], delta: number[] = [];
        own.src.forEach((s, i) => {
          const d = [0, 1, 2].map((k) => drawn[s * 3 + k] - base[s * 3 + k]);
          if (Math.hypot(d[0], d[1], d[2]) > 0.0008) { index.push(i); delta.push(...d); }
        });
        out[name] = { mesh: weld(as, [w.skin.armour], {}), tuck: [index, delta] };
      }
      return out;
    },
  };
}

type Part = { bone: string; geo: THREE.BufferGeometry; color: THREE.Color };
/** One code-built body with the list of parts it was made from. */
function classic(look: Any, armour: Any = {}, paint: Any = {}) {
  const rig: Any = buildHuman({ ...lookToHuman(look, armour), headScale: 0.92, ...paint });
  const parts = (globalThis as Any).__parts as Part[];
  let v = 0, f = 0;
  const list = parts.map((p) => {
    const n = p.geo.getAttribute("position").count, i = p.geo.index!.count, out = { v0: v, v1: v + n, f0: f, f1: f + i, color: p.color.clone(), key: "" };
    const a = p.geo.getAttribute("position");
    let h = 7;
    for (let k = 0; k < a.count; k += 3) h = (Math.imul(h, 31) + Math.round(a.getX(k) * 1e4) * 3 + Math.round(a.getY(k) * 1e4) * 7 + Math.round(a.getZ(k) * 1e4) * 13) | 0;
    out.key = p.bone + a.count + ":" + h + ":" + p.color.getHexString();
    v += n; f += i;
    return out;
  });
  return { rig, list };
}
type Built = ReturnType<typeof classic>;
/** which colour of the look each part takes: found by changing one colour and seeing what else changes */
function slots(look: Any, armour: Any, b: Built) {
  const base = lookToHuman(look, armour) as Any, out = b.list.map(() => 0);
  (["skin", "hair", "coat"] as const).forEach((n, k) => { const other = classic(look, armour, { [n]: 0x12fe35 }); other.list.forEach((p, i) => { if (!p.color.equals(b.list[i].color)) out[i] = k + 1; }); });
  const of = [null, base.skin, base.hair, base.coat].map((c) => (c === null ? null : new THREE.Color(c)));
  return (_m: THREE.Mesh, vertex: number) => {
    const i = b.list.findIndex((p) => vertex >= p.v0 && vertex < p.v1), s = out[i], c = b.list[i].color, w = of[s];
    return w ? ([s, c.r / w.r, c.g / w.g, c.b / w.b] as [number, number, number, number]) : null;
  };
}
function only(b: Built, keep: (p: Built["list"][number]) => boolean) {
  const m = b.rig.mesh as THREE.SkinnedMesh, g = m.geometry.clone(), idx = m.geometry.index!, want: number[] = [];
  for (const p of b.list) if (keep(p)) for (let i = p.f0; i < p.f1; i++) want.push(idx.getX(i));
  g.setIndex(want);
  const out = new THREE.SkinnedMesh(g, m.material);
  out.name = "part";
  out.bind(m.skeleton, m.bindMatrix);
  return want.length ? out : null;
}
const minus = (a: Built, b: Built) => { const have = new Map<string, number>(); for (const p of b.list) have.set(p.key, (have.get(p.key) ?? 0) + 1); return new Set(a.list.filter((p) => { const n = have.get(p.key) ?? 0; if (n) have.set(p.key, n - 1); return !n; })); };

/** The body of the character creator: every option there shows on it. */
function heroClassic(body: number): Subject {
  const bald = { ...plain, body, hair: 3 }, b = classic(bald), root = new THREE.Group().add(b.rig.group), poser = new Poser(b.rig);
  const kits = SLOTS.map((slot) => [slot, minus(b, classic(bald, { [slot]: "leather" }))] as const);
  const off = new Set(kits.flatMap(([, s]) => [...s]));
  const naked = only(b, (p) => !off.has(p))!;
  b.rig.mesh.parent.add(naked);
  const actions = heroActions(b.rig, poser, () => {});
  actions[0].begin!();
  const bone = (n: string) => b.rig.bones[n] as THREE.Object3D;
  const slotOf = slots(bald, {}, b);
  return {
    id: "hero_classic_" + body, root, actions, height: b.rig.height, sockets: pegs(b.rig, bone, bone), skip: (m) => m !== naked, slotOf, meta: { group: "hero", body },
    pieces: (rec) => {
      const out: Record<string, Piece> = {};
      const add = (name: string, x: Built, set: Set<Any>, look: Any, armour: Any) => { const m = only(x, (p) => set.has(p)); if (m) { x.rig.group.add(m); out[name] = { mesh: weld(stand(rec, x.rig.group), [m], { slotOf: slots(look, armour, x) }) }; } };
      for (const [slot, set] of kits) add("kit_" + slot, b, set, bald, {});
      ["tied", "short", "long"].forEach((n, i) => {
        const look = { ...bald, hair: i }, h = classic(look), under = classic(look, { head: "leather" });
        const cap = minus(h, under);
        // a cap of hair goes under any helm; what hangs below it stays out of all but the closed ones
        if (n === "short") add("hair_cap", h, cap, look, {});
        const rest = minus(h, b); for (const p of cap) rest.delete(p);
        add("hair_" + n, h, rest, look, {});
      });
      const bearded = { ...bald, beard: 1 }, bb = classic(bearded);
      add("beard", bb, minus(bb, b), bearded, {});
      for (const style of ARMOUR_STYLES) for (const slot of SLOTS) { const a = { [slot]: style }, x = classic(bald, a); add(style + "_" + slot, x, minus(x, b), bald, a); }
      return out;
    },
  };
}

/** Pictures of dressed heroes to hold the native ones against. */
async function looks(): Promise<null> {
  const all = (s: string) => Object.fromEntries(SLOTS.map((x) => [x, s]));
  const sets: [string, Any, Any][] = [...ARMOUR_STYLES.map((s: string) => [s, plain, all(s)] as [string, Any, Any]), ["bare", plain, {}], ["mixed", plain, { head: "steel", chest: "leather", hands: "iron", legs: "hound", feet: "bk" }]];
  const pose = async (id: string, rig: Any, poser: Any, after: () => void) => {
    const root = new THREE.Group().add(rig.group), a = heroActions(rig, poser, after), by = (n: string) => a.find((x) => x.name === n)!;
    a[0].begin!();
    await shots({ id, root, actions: a }, { restBox: [-0.5, 0, -0.3, 0.5, 1.85, 0.3] }, [[by("idle"), 0], [by("run"), 0.2], [by("attack_heavy"), 0.3], [by("block"), 0.5]]);
  };
  for (const [name, look, armour] of sets) { const h = await archer(look, armour); await pose("look_archer_" + name, h.rig, h.poser, () => h.skin.sync()); }
  const people: [string, Any, Any][] = [...sets, ...[0, 1, 2, 3].map((i) => ["hair_" + i, { body: i % 3, skin: i, hair: i, hairColor: i + 1, coat: i + 1, beard: i % 2 }, {}] as [string, Any, Any]), ["helmed", { ...plain, hair: 2, beard: 1, skin: 4, hairColor: 5 }, { head: "leather" }]];
  for (const [name, look, armour] of people) { const x = classic(look, armour); await pose("look_classic_" + name, x.rig, new Poser(x.rig), () => {}); }
  await save("looks.json", JSON.stringify({ archer: sets, classic: people, skins: SKINS, hairs: HAIRS, coats: COATS, arm: ARM_COL }));
  return null;
}

/** The arms seen in first person, in the eye's own space (looking down -Z, 62 degrees tall). */
function arms(): Subject {
  const look = lookToHuman(plain), fp: Any = new FirstPerson(look), root = new THREE.Group();
  const [l, r] = [fp.left.children.find((o: Any) => o.isMesh), fp.right.children.find((o: Any) => o.isMesh)];
  l.name = "hand_mesh_l"; r.name = "hand_mesh_r"; fp.left.name = "hand_l"; fp.right.name = "hand_r"; fp.armL.name = "sleeve_l"; fp.armR.name = "sleeve_r";
  root.add(fp.left, fp.right, fp.armL, fp.armR);
  const hr = new THREE.Object3D(), hl = new THREE.Object3D(), sh = new THREE.Object3D();
  hr.name = "socket_hand_r"; hl.name = "socket_hand_l"; sh.name = "socket_shield";
  fp.right.add(hr); fp.left.add(hl, sh);
  sh.rotation.set(0, -0.45, 0); sh.position.set(-0.06, -0.035, -0.075); sh.scale.setScalar(0.83);
  const p: Any = {};
  let stride = 0, family = "sword", mining = false, sp = 0;
  const calm = (f: string) => { Object.assign(p, { action: "none", at: 0, dur: 1, hitAt: 0.4, phase: 0, blocking: false, blockT: 0, holding: false, holdT: 0, sprint: false, stam: 100, maxStam: 100 }); family = f; mining = false; sp = 0; stride = 0; for (let i = 0; i < 40; i++) step(1 / 30); };
  const step = (dt: number) => {
    p.phase = advanceHumanGait(p.phase, sp, p.sprint, dt);
    stride += (Math.min(1, sp / WALK) - stride) * (1 - Math.exp(-dt * 10));
    if (p.action !== "none") p.at += dt;
    if (p.blocking) p.blockT += dt;
    if (p.holding) p.holdT += dt;
    fp.pose(p, family, dt, 0, 16 / 9, stride, false, mining);
    hr.rotation.copy(fp.weapon.rotation); hl.rotation.set(0, Math.PI, 0);
    if (family === "bow") hr.rotation.set(-0.32, 0.28, 0);
  };
  const loop = (name: string, f: string, o: Any = {}, v = 0): Action => ({ name, loop: true, dur: 4, ref: v, period: () => (v ? (2 * Math.PI) / advanceHumanGait(0, v, !!o.sprint, 1) : 0.5), begin: () => { calm(f); Object.assign(p, o); sp = v; }, step });
  const once = (name: string, f: string, action: string, dur: number, hit: number, mine = false): Action => ({ name, dur, strike: hit * dur, begin: () => { calm(f); mining = mine; Object.assign(p, { action, dur, hitAt: hit, at: 0 }); }, step });
  const hit = (x: string) => hitWindow(x, true).at;
  const set = (tail: string, f: string): Action[] => [
    ...(tail === "" || tail === "_bow" || tail === "_tool" ? [loop("idle" + tail, f), loop("walk" + tail, f, {}, WALK), loop("run" + tail, f, { sprint: true }, SPRINT), loop("block" + tail, f, { blocking: true })] : []),
    loop("charge" + tail, f, { holding: true, action: "charge", dur: 99 }), once("attack_1" + tail, f, "light1", 0.38, hit("light1")), once("attack_2" + tail, f, "light2", 0.38, hit("light2")), once("attack_3" + tail, f, "light3", 0.5, hit("light3")), once("attack_heavy" + tail, f, "heavy", 0.62, hit("heavy")),
  ];
  const actions = [...set("", "sword"), ...set("_tool", "axe"), ...set("_thrust", "dagger"), ...set("_fists", "fists"), ...set("_bow", "bow"), once("cast", "sword", "cast", 0.5, hit("cast")), once("mine", "pick", "gather", 0.7, hit("gather.mine"), true), once("gather", "sword", "gather", 0.62, hit("gather.mine")), once("hurt", "sword", "hurt", 0.35, 0), once("dodge", "sword", "dodge", 0.46, 0),
    { name: "parry", dur: 0.3, begin: () => { calm("sword"); p.blocking = true; for (let i = 0; i < 20; i++) step(1 / 30); fp.deflect(); }, step } as Action];
  // the coat's colour is the sleeve's: worn on the chest it takes that armour's
  const coat = new THREE.Color(look.coat), skin = new THREE.Color(look.skin);
  const slotOf = (m: THREE.Mesh, i: number) => {
    const c = m.geometry.getAttribute("color"), rgb = [c.getX(i), c.getY(i), c.getZ(i)];
    for (const [s, w] of [[1, skin], [3, coat]] as const) for (const k of [1, 0.65]) if (Math.abs(rgb[0] - w.r * k) + Math.abs(rgb[1] - w.g * k) + Math.abs(rgb[2] - w.b * k) < 0.002) return [s, k, k, k] as [number, number, number, number];
    return null;
  };
  return {
    id: "hero_arms", root, actions, height: 0.6, sockets: { hand_r: hr, hand_l: hl, shield: sh }, slotOf, skip: (m) => ![l, r, fp.armL, fp.armR].includes(m), meta: { group: "arms", fov: 62 },
    pieces: (rec) => {
      const out: Record<string, Piece> = {};
      const four = [l, r, fp.armL, fp.armR] as THREE.Mesh[], old = four.map((m) => m.geometry);
      for (const style of ["bare", ...ARMOUR_STYLES]) {
        const g: Any = new FirstPerson(lookToHuman(plain, style === "bare" ? {} : { hands: style }));
        [g.hand, g.hand, g.sleeve, g.sleeve].forEach((x, i) => (four[i].geometry = x));
        out[style + "_hands"] = { mesh: weld(rec, four, { slotOf }) };
      }
      four.forEach((m, i) => (m.geometry = old[i]));
      return out;
    },
  };
}

const still = (id: string, o: THREE.Object3D, meta: Any): Subject => ({ id, root: new THREE.Group().add(o), actions: [{ name: "idle", loop: true, dur: 0.1, settle: 0, period: () => 0.1, step: () => {} }], atlas: 512, meta: { group: "item", ...meta } });
/** waits until a model that swaps its own parts in has stopped changing */
async function settled(o: THREE.Object3D) {
  const print = () => { let s = ""; o.traverse((x) => (s += x.uuid)); return s; };
  let was = print(), quiet = performance.now();
  while (performance.now() - quiet < 900) { await new Promise((r) => setTimeout(r, 60)); const now = print(); if (now !== was) { was = now; quiet = performance.now(); } }
}
async function item(id: string): Promise<Subject> {
  const def = (PLAY_ITEMS as Any)[id];
  heldModels.hammer = true;
  let held: THREE.Object3D = weaponModel(id === "arm_stump_shield" ? "shield" : id), hand = "hand_r";
  const good = def ? resolveWeapons01Held(def) : null, wood = def ? resolveMeshy18Held({ id, family: def.family ?? "", moveset: def.moveset ?? "" }) : null;
  if (good) {
    const body = (await loadModel(weapons01Url(good.file))).scene.clone(true);
    body.rotation.set(...(good.fit.rot as [number, number, number]));
    body.scale.setScalar(good.fit.scale);
    body.position.set(...(good.fit.at as [number, number, number]));
    held = new THREE.Group().add(body);
    if (good.hand === "L") hand = "hand_l";
  } else if (wood && def.slot === "off") {
    const face = (await loadModel(meshy18Url(`${wood.key}.glb`))).scene.clone(true);
    face.scale.setScalar(0.7);
    face.position.y = -0.4 * 0.7;
    held = new THREE.Group().add(face);
  } else {
    await settled(held);
    let any = false;
    held.traverse((o) => (any ||= (o as THREE.Mesh).isMesh));
    // the hammered buckler has no family in the item table, so the browser draws nothing on the arm: it gets the plain round shield
    if (!any) held = weaponModel("shield");
  }
  if (def?.slot === "off") hand = "shield";
  return still("item_" + id, held, { id, hand, family: def?.family ?? "", moveset: def?.moveset ?? "" });
}

const CHARM: Record<string, () => THREE.BufferGeometry> = {
  fang: () => new THREE.ConeGeometry(0.022, 0.09, 6).rotateX(Math.PI), bone: () => new THREE.CylinderGeometry(0.01, 0.014, 0.1, 6), coin: () => new THREE.CylinderGeometry(0.032, 0.032, 0.008, 12).rotateX(Math.PI / 2),
  cog: () => new THREE.TorusGeometry(0.026, 0.01, 4, 8), ring: () => new THREE.TorusGeometry(0.026, 0.006, 6, 14), feather: () => new THREE.ConeGeometry(0.016, 0.12, 4).scale(1, 1, 0.3).rotateX(Math.PI),
  stone: () => new THREE.DodecahedronGeometry(0.028), shell: () => new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.8, 0.5),
};

export async function hero(book: Map<string, Maker>) {
  await loadClips("/models/adv_knight.clips.json");
  book.set("hero_archer", heroArcher);
  for (const b of [0, 1, 2]) book.set("hero_classic_" + b, async () => heroClassic(b));
  book.set("hero_arms", async () => arms());
  book.set("looks", looks as Any);
  const held = Object.values(PLAY_ITEMS as Record<string, Any>).filter((d) => (d.slot === "main" && d.id !== "wpn_fists") || d.slot === "off").map((d) => d.id as string);
  for (const id of [...held, "club", "cudgel", "bigclub", "spear", "musket", "lantern", "hammer"]) book.set("item_" + id, () => item(id));
  book.set("item_arrow", async () => still("item_arrow", (await loadModel(weapons01Url("shared_weapon_arrow_plain.glb"))).scene.clone(true), { id: "arrow", hand: "" }));
  for (const id of WORN_TRINKETS) {
    const where = id === "trk_hound_bell" ? "belt" : id.endsWith("_ring") ? "wrist" : "chest", at = id === "trk_hound_bell" ? [-0.265, 0.07, -0.17] : [0, 0, 0];
    book.set("item_" + id, async () => still("item_" + id, trinketMesh(id)!, { id, hand: where, at }));
    if (where === "chest") book.set("item_" + id + "_plate", async () => still("item_" + id + "_plate", trinketMesh(id, false, true)!, { id, hand: where, at, over: "chest" }));
    if (where === "wrist") book.set("item_" + id + "_bare", async () => still("item_" + id + "_bare", trinketMesh(id, true)!, { id, hand: where, at }));
  }
  for (const [n, g] of Object.entries(CHARM)) book.set("item_charm_" + n, async () => still("item_charm_" + n, new THREE.Mesh(g(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: n === "coin" || n === "ring" || n === "cog" ? 0.7 : 0 })), { id: "charm_" + n, hand: "charm" }));
}
export type { Welded };
