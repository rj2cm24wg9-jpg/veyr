/** The recording page: every figure of the browser game, made by its own class and driven by its own pose code. */
import * as THREE from "three";
import { packPieces, record, useRenderer, type Action, type Subject } from "./record.ts";
import { MOB_KINDS, Mob, __MODELS, __MOBS } from "/src/game/play/mobs.ts";
import { setModelRenderer } from "/src/game/engine/models.ts";
import { setNpcRenderer } from "/src/game/engine/npcdress.ts";
import { NPCS, VOSS_NPCS, Npc, npcQuality } from "/src/game/play/npcs.ts";
import { KINGDOM_NPCS } from "/src/game/world/zones/kingdom_npcs.ts";
import { MIRE_NPCS } from "/src/game/world/zones/mire_npcs.ts";
import { WASTE_NPCS } from "/src/game/world/zones/waste_npcs.ts";
import { Poser, poseHuman } from "/src/game/engine/rig.ts";
import { SOLDIER_KINDS, buildSoldier } from "/src/game/engine/soldiers.ts";
import { weaponModel } from "/src/game/play/weapons.ts";

type Any = any; // the classes' private fields are read here on purpose

const canvas = document.createElement("canvas");
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(256, 320, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
useRenderer(renderer);
setModelRenderer(renderer);
setNpcRenderer(renderer);
npcQuality.detail = 1;

/** Answers anything a figure may ask of the world with nothing. */
export const nil: Any = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : nil),
  apply: () => nil,
  set: () => true,
});
export const world = (parent: THREE.Object3D) => {
  const player = { x: 0, y: 0, z: 50, yaw: 0, hp: 100, maxHp: 100, iframe: 0, blocking: false, blockT: 0, shield: false, dead: false, zone: "none" };
  return {
    time: 0, player, hurtPlayer: () => false, players: () => [player], hurt: () => false, dust: nil, sparks: nil, decals: nil, flashes: nil, beam: nil,
    audio: nil, col: { resolve: (x: number, z: number) => ({ x, z }) }, groundAt: () => 0, blocked: () => false, shake: () => {}, heard: () => false,
    floater: () => {}, combat: () => {}, parent: () => parent, say: () => {}, flag: () => false, sheltered: () => false, hazard: () => {}, speak: () => {}, party: () => 1,
  } as Any;
};
export const wait = async (ok: () => unknown, ms = 40000, what = "") => {
  const t = performance.now();
  while (!ok()) {
    if (performance.now() - t > ms) throw new Error("waited too long " + what);
    await new Promise((r) => setTimeout(r, 20));
  }
};
/** the length of the clip a body is playing, or undefined where nothing plays at a rate of its own */
export const clipLength = (a: Any) => () => {
  const x = a?.actions?.get(a.current);
  return x && x.timeScale > 0 ? x.getClip().duration / x.timeScale : undefined;
};
export const FINGERS = /(Thumb|Index|Middle|Ring|Pinky|HeadTop|Toe_End|ToeEnd|_end$|_End$|_leaf$|headfront)/;

// ---------------------------------------------------------------------------------------------- foes and animals

async function mob(kind: string, variant: number): Promise<Subject> {
  const root = new THREE.Group();
  const env = world(root);
  const worn = __MODELS[kind];
  let m: Any = null;
  for (let i = 0; i < 64; i++) {
    m = new Mob(kind as Any, 0, 0, "over" as Any, env);
    // the same coat for all: a look of its own is a tint at run time
    if (!worn || m.id % worn.urls.length === variant) break;
    root.remove(m.rig.group);
    m.dispose?.();
  }
  if (worn && kind !== "mouse") await wait(() => m.actor, 60000, kind);
  const cfg = { ...m.cfg };
  const mended = kind === "wolf" ? mendWolf(m) : null;
  const set = (o: Any) => {
    Object.assign(m, { state: "idle", t: 0, atk: null, speed: 0, aggro: false, deadT: 0, noticeT: 0, lurking: false, yaw: 0, x: 0, y: 0, z: 0, homeX: 0, homeZ: 0, react: null, flash: 0, cfg: { ...cfg } }, o);
  };
  const rest = m.rig.group;
  const step = (dt: number) => { env.time += dt; m.yaw = 0; m.animate(dt); mended?.(env.time); };
  const calm = () => { rest.rotation.set(0, 0, 0); set({}); if (m.wild) m.wild.state = "idle"; for (let i = 0; i < 30; i++) step(1 / 30); };
  const period = kind === "wolf" ? () => (m.speed > 0.2 ? clipLength(m.actor)() : 3) : clipLength(m.actor);
  const cl = m.clips, has = (n: string) => !!m.actor?.has(n);
  const loop = (name: string, o: Any, wild?: string, ref?: number): Action => ({
    name, loop: true, dur: 5, ref, period, begin: () => { calm(); if (o.run) { o = { ...o }; const run = o.run; delete o.run; set({ ...o, cfg: { ...cfg, run } }); } else set(o); if (wild && m.wild) m.wild.state = wild; }, step,
  });
  const walk = cl ? Math.max(0.8, cfg.speed) : m.actor ? (m.beast || m.gob ? 1.4 : 1.5) : cfg.speed;
  const run = cl ? cfg.run * 0.85 : m.actor ? (m.beast ? 5.5 : 4.2) : cfg.run;
  const list: Action[] = [loop("idle", {}), loop("idle_combat", { aggro: true, state: "chase" }), loop("walk", { speed: walk, state: "chase", run: 1000 }, undefined, walk), loop("run", { speed: run, state: "chase", run: cl ? undefined : 1 }, undefined, run)];
  if (cl) list[3] = loop("run", { speed: run, state: "chase" }, undefined, run);
  if (m.wild) {
    for (const s of ["graze", "alert", "rest"]) list.push(loop(s, {}, s));
  } else if (["boar", "deer"].includes(kind)) list.push(loop("graze", {}));
  if (cl?.lurk && has(cl.lurk)) list.push(loop("lurk", { lurking: true }));
  if (cl?.notice && has(cl.notice)) {
    list.push({ name: "notice", dur: 1.1, begin: () => { calm(); set({ aggro: true, state: "chase", noticeT: 1.1 }); }, step: (dt) => { m.noticeT = Math.max(0.0001, m.noticeT - dt); step(dt); } });
  }
  for (const a of cfg.attacks ?? []) {
    list.push({
      name: "attack_" + a.name, dur: a.tell + a.active + Math.min(a.recover, 1.2), strike: a.tell + (a.ground ? a.active * 0.5 : 0),
      meta: { tell: a.tell, active: a.active, recover: a.recover, range: a.range, ground: !!a.ground },
      begin: () => { calm(); m.swing = m.id % 2 && !["undead_knight", "kennelmaster"].includes(kind) ? "1H_Melee_Attack_Slice_Diagonal" : ["undead_knight", "kennelmaster"].includes(kind) ? "2H_Melee_Attack_Chop" : "1H_Melee_Attack_Chop"; set({ aggro: true, state: "tell", atk: a, t: a.tell }); },
      step: (dt) => {
        m.t -= dt;
        if (m.t <= 0 && m.state === "tell") { m.state = "active"; m.t += a.active; }
        else if (m.t <= 0 && m.state === "active") { m.state = "recover"; m.t += a.recover; }
        step(dt);
      },
    });
  }
  list.push({ name: "hurt", dur: 0.7, begin: () => { calm(); set({ aggro: true, state: "stagger", t: 0.7 }); }, step: (dt) => { m.t -= dt; step(dt); } });
  list.push({ name: "dead", dur: Math.min(3.4, Math.max(1.5, m.actor ? m.actor.duration(m.actor.has("Death") ? "Death" : m.actor.has("Death_A") ? "Death_A" : cl?.death ?? "dead") + 0.2 : 2)), begin: () => { calm(); set({ state: "dead" }); }, step: (dt) => { m.deadT += dt; step(dt); } });
  const url = worn?.urls[variant] ?? "";
  return {
    id: "foe_" + kind + (variant ? "_v" + variant : ""), root, actions: list, height: cfg.height, fold: FINGERS, atlas: 512,
    sockets: { hand_r: m.actor?.handR ?? m.rig.sockets?.gripR, hand_l: m.actor?.handL ?? m.rig.sockets?.gripL },
    meta: { group: "foe", kind, variant, model: url, walk: cfg.speed, run: cfg.run },
  };
}

/**
 * The Hearthfen wolf's file holds a walk and nothing else, so in the browser it runs, bites and dies as a statue. Its run is
 * its walk hurried; the rest is the whole body leaning, leaping and falling, with the states' own timing.
 */
function mendWolf(m: Any) {
  const a = m.actor, pose = a.pose.bind(a), ease = (x: number) => x * x * (3 - 2 * x), sat = (x: number) => Math.min(1, Math.max(0, x));
  a.pose = (name: string, dt: number, at?: number, rate = 1, fade = 8) => {
    if (a.has(name)) return pose(name, dt, at, rate, fade);
    if (name === "Gallop") return pose("Walk", dt, undefined, 1.9 * rate, fade);
    return pose("Walk", dt, 0.02, 0, 10);
  };
  return (t: number) => {
    let pitch = 0, roll = 0, y = 0, z = 0;
    const s = m.state, atk = m.atk, k = atk && s === "tell" ? 1 - Math.max(0, m.t) / atk.tell : atk && s === "active" ? 1 - Math.max(0, m.t) / atk.active : 0;
    const leap = atk?.hitPose === "pounce";
    if (s === "tell") { y = -0.13 * ease(k); z = -0.16 * ease(k); pitch = 0.1 * ease(k); }
    else if (s === "active") { y = leap ? 0.42 * Math.sin(k * Math.PI) - 0.13 * (1 - k) : -0.05; z = -0.16 + (leap ? 0.4 : 0.34) * ease(k); pitch = leap ? -0.42 * Math.sin(k * Math.PI) : 0.12 - 0.3 * Math.sin(k * Math.PI); }
    else if (s === "recover") { const e = 1 - sat((atk.recover - m.t) / 0.35); z = (leap ? 0.24 : 0.18) * e; pitch = 0.08 * e; }
    else if (s === "stagger") { const e = Math.sin(sat(1 - m.t / 0.7) * Math.PI); roll = 0.16 * e; pitch = -0.12 * e; z = -0.1 * e; }
    else if (s === "dead") { const e = ease(sat(m.deadT / 0.7)); roll = 1.5 * e; y = 0.17 * e; pitch = 0.1 * Math.sin(e * Math.PI); }
    else if (m.speed > cfgRun(m)) pitch = 0.07 * Math.sin(t * 11);
    else if (m.speed < 0.2) y = -0.012 + 0.012 * Math.sin((t * Math.PI * 2) / 3);
    a.root.rotation.set(pitch, 0, roll);
    a.root.position.set(0, y, z);
  };
}
const cfgRun = (m: Any) => m.cfg.run * 0.75;

// ---------------------------------------------------------------------------------------------- people

const ALL_NPCS: [string, Any][] = ([["hearthfen", NPCS], ["voss", VOSS_NPCS], ["kingdom", KINGDOM_NPCS], ["mire", MIRE_NPCS], ["waste", WASTE_NPCS]] as Any).flatMap(([p, l]: Any) => l.map((d: Any) => [p, d]));
async function npc(def: Any, where: string): Promise<Subject> {
  const root = new THREE.Group();
  const n: Any = new Npc(def, root);
  n.x = n.z = 0;
  if (!def.realisticBase) await wait(() => n.actor, 60000, def.id);
  let t = 0;
  const s = { move: 0, action: "none" as string };
  const step = (dt: number) => {
    t += dt;
    n.phase += ((s.move * PACE) / 1.15) * dt * Math.PI;
    n.rig.group.position.set(0, 0, 0);
    n.rig.group.rotation.y = 0;
    const act = s.action;
    const hp = { t, move: s.move, phase: n.phase, action: act, at: 0, block: false, armed: !!def.hold && act === "none" };
    if (n.actor && n.pose) n.pose(act === "hammer" || act === "gather" ? { ...hp, at: (t * 0.4) % 1 } : hp, dt);
    else poseHuman(n.poser, hp as Any, dt);
  };
  const own = clipLength(n.actor);
  const loop = (name: string, action: string, move = 0, ref = 0): Action => ({
    name, loop: true, dur: 5, ref, period: () => own() ?? (action === "hammer" || action === "gather" ? 2.5 : undefined),
    begin: () => { s.move = 0; s.action = "none"; for (let i = 0; i < 30; i++) step(1 / 30); s.move = move; s.action = action; }, step,
  });
  const pace = Math.min(def.speed ?? 1.25, 1.6);
  return {
    id: "npc_" + def.id, root, height: def.look?.height ?? 1.75, fold: FINGERS, atlas: 512,
    actions: [loop("idle", "none"), loop("walk", "none", pace / PACE, pace), loop("run", "none", 3.4 / PACE, 3.4), ...["talk", "gather", "hammer", "cheer", "sweep"].map((a) => loop(a, a))],
    sockets: { hand_r: n.actor?.handR ?? n.rig.sockets.gripR, hand_l: n.actor?.handL ?? n.rig.sockets.gripL },
    meta: { group: "npc", id: def.id, name: def.name, where, hold: def.hold ?? "" },
  };
}
const PACE = 1.35;

async function soldier(kind: string): Promise<Subject> {
  const rig: Any = buildSoldier(kind as Any), root = new THREE.Group().add(rig.group), poser = new Poser(rig);
  rig.sockets.gripR.add(weaponModel(kind === "archer" ? "wpn_rusty_dagger" : kind === "knight" ? "wpn_steel_sword" : "spear"));
  return { id: "soldier_" + kind, root, height: rig.height, atlas: 512, actions: human(poser, true), sockets: { hand_r: rig.sockets.gripR, hand_l: rig.sockets.gripL, back: rig.sockets.back }, meta: { group: "soldier", kind } };
}

/** What the code-built people can do, at the pace the game does it. */
export function human(poser: Any, armed: boolean, after?: (dt: number) => void): Action[] {
  let t = 0, phase = 0;
  const s: Any = { move: 0, action: "none", at: 0, block: false, dur: 1 };
  const step = (dt: number) => {
    t += dt;
    phase += ((s.move * 2.2) / 1.15) * dt * Math.PI;
    if (s.dur) s.at += dt / s.dur;
    poseHuman(poser, { t, move: s.move, phase, action: s.action, at: s.action === "dead" ? s.at * s.dur : Math.min(1, s.at), block: s.block, armed }, dt);
    after?.(dt);
  };
  const calm = () => { Object.assign(s, { move: 0, action: "none", at: 0, block: false, dur: 0 }); for (let i = 0; i < 30; i++) step(1 / 30); };
  const loop = (name: string, o: Any, ref = 0): Action => ({ name, loop: true, dur: 5, ref, begin: () => { calm(); Object.assign(s, o); }, step });
  const shot = (name: string, action: string, dur: number, strike = -1): Action => ({ name, dur, strike, begin: () => { calm(); Object.assign(s, { action, dur, at: 0 }); }, step });
  return [loop("idle", {}), loop("walk", { move: 0.6 }, 1.32), loop("run", { move: 1.6 }, 3.52), loop("block", { block: true }), loop("talk", { action: "talk" }), loop("march", { action: "march", move: 0.5 }, 1.1),
    shot("attack_1", "light1", 0.8, 0.32), shot("attack_2", "light2", 0.8, 0.32), shot("attack_heavy", "heavy", 1.1, 0.5), shot("hurt", "hurt", 0.7), shot("dead", "dead", 2)];
}

// ---------------------------------------------------------------------------------------------- pictures to compare with

const lamp = new THREE.DirectionalLight(0xfff0dc, 2.6);
lamp.position.set(2, 4, 3);
const fill = new THREE.HemisphereLight(0xc8d4e8, 0x54483c, 1.6);
export async function shots(sub: Subject, head: Any, only?: [Action, number][]) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x55585c);
  scene.add(sub.root, lamp, fill);
  const b = head.restBox as number[];
  const c = new THREE.Vector3((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
  const r = Math.max(b[4] - b[1], b[3] - b[0], b[5] - b[2], 0.2);
  const cam = new THREE.PerspectiveCamera(30, 256 / 320, 0.01, 200);
  cam.position.set(c.x + r * 1.3, c.y + r * 0.45, c.z + r * 2.2);
  cam.lookAt(c);
  head.view = { eye: cam.position.toArray(), at: c.toArray(), fov: 30 };
  const strip = document.createElement("canvas");
  const pick = only ?? picks(sub.actions);
  strip.width = 256 * pick.length;
  strip.height = 320;
  const g = strip.getContext("2d")!;
  head.picks = [];
  for (const [i, [a, when]] of pick.entries()) {
    a.begin?.();
    let t = 0;
    const settle = Math.round((a.settle ?? (a.loop ? 2.5 : 0)) * 30);
    for (let n = 0; n < settle; n++) a.step(1 / 30, (t += 1 / 30));
    for (let n = 0; n < Math.round(when * 30); n++) a.step(1 / 30, (t += 1 / 30));
    scene.updateMatrixWorld(true);
    renderer.render(scene, cam);
    g.drawImage(canvas, 256 * i, 0);
    head.picks.push([a.name, when]);
  }
  const blob = await new Promise<Blob>((ok) => strip.toBlob((x) => ok(x!), "image/png"));
  await save(sub.id + ".png", blob);
}
/** at rest, on the move, striking, and one more */
export function picks(actions: Action[]): [Action, number][] {
  const by = (re: RegExp) => actions.find((a) => re.test(a.name));
  const out: [Action, number][] = [[actions[0], 0]];
  const run = by(/^(run|walk|waddle|charge|stalk)$/);
  if (run && run !== actions[0]) out.push([run, 0.2]);
  const hit = actions.filter((a) => (a.strike ?? -1) > 0);
  if (hit[0]) out.push([hit[0], Math.max(0.03, hit[0].strike! + 0.1)]);
  if (hit[1]) out.push([hit[1], hit[1].strike! * 0.9]);
  for (const re of [/^(talk|spin|fly|rite)$/, /^(sweep|block|graze|guard)$/, /^(dead|dying)$/, /^hammer$/]) { const a = by(re); if (a && out.length < 5 && !out.some((x) => x[0] === a)) out.push([a, a.loop ? 0.5 : a.dur]); }
  return out;
}
export const save = (name: string, body: BodyInit) => fetch("/__save/" + name, { method: "POST", body });

// ---------------------------------------------------------------------------------------------- the book of figures

export type Maker = () => Promise<Subject | Subject[] | null>;
const book = new Map<string, Maker>();
for (const kind of MOB_KINDS) {
  const n = kind === "mouse" ? 1 : __MODELS[kind]?.urls.length ?? 1;
  for (let v = 0; v < n; v++) book.set("foe_" + kind + (v ? "_v" + v : ""), () => mob(kind, v));
}
for (const [where, d] of ALL_NPCS) book.set("npc_" + d.id, () => npc(d, where));
for (const k of SOLDIER_KINDS) book.set("soldier_" + k, () => soldier(k));

(window as Any).cap = {
  ready: false,
  list: () => [...book.keys()],
  foes: MOB_KINDS, npcs: ALL_NPCS.map(([, d]) => d.id),
  async make(id: string) {
    const made = await book.get(id)!();
    if (!made) return "own files";
    const notes: string[] = [];
    for (const sub of Array.isArray(made) ? made : [made]) {
      const { head, bin, picture, scene, rig, body } = record(sub);
      if (sub.pieces) {
        const p = packPieces(sub.pieces(rig, body));
        await save(sub.id + ".pieces.json", JSON.stringify(p.head));
        await save(sub.id + ".pieces.bin", p.bin as Any);
        notes.push(Object.keys(p.head).length + " pieces");
      }
      await shots(sub, head);
      if (picture) {
        const c = document.createElement("canvas");
        c.width = picture.w;
        c.height = picture.h;
        c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(picture.data.map((x, i) => (i % 4 === 3 ? 255 : x))), picture.w, picture.h), 0, 0);
        await save(sub.id + ".atlas.png", await new Promise<Blob>((ok) => c.toBlob((x) => ok(x!), "image/png")));
      }
      await save(sub.id + ".bin", bin as Any);
      await save(sub.id + ".json", JSON.stringify(head));
      scene.clear();
      notes.push(`${sub.id}: ${head.bones.length} bones, ${head.mesh.indices / 3} tris, ${head.mesh.textured ? "picture " + picture!.w : "vertex colours"}, ${head.clips.length} clips, ${(bin.byteLength / 1024) | 0} kB`);
    }
    return notes.join(" | ");
  },
};
import("./page_more.ts").then((m) => m.more(book)).then(() => ((window as Any).cap.ready = true));
