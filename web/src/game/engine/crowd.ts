import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { DisposeLater } from "./dispose";

/**
 * Instanced background people. One InstancedMesh per body shape; each is a human of under a thousand triangles
 * (7.5 heads tall, rounded limbs, no chibi proportions) whose clips (stand, walk, talk, sweep, hoe, carry, stand with a basket, reach up to
 * light a lantern) are
 * baked once into a float texture and played on the GPU, so a crowd of forty is three to five draw calls and no
 * per-person skinning or mixer. Skin, hair and the two cloth colours are per person, so nobody shares an outfit
 * and variety costs no draw call. A broom, a hoe and a basket are part of the body and folded away to a point in
 * the clips that do not use them.
 *
 * The body is built from primitives in this file (no third-party asset, no texture). It is for people seen beyond
 * a few metres; anyone you can talk to is a full KayKit or Meshy body (engine/npcdress.ts).
 */

export type Costume = {
  boots: number;
  /** "tunic": trousers and a belted tunic; "dress": a long skirt and apron; "cloak": a hooded cloak, hunched */
  cut: "tunic" | "dress" | "cloak";
  /** a hat: straw brim, or none */
  hat?: "straw" | "cap";
  height: number;
};

/** One person's colours (sRGB hex), applied per instance. */
export type Outfit = { skin: number; hair: number; top: number; bottom: number };

/** 12 frames of each clip, one after another, as rows of the texture */
export const FRAMES = 12;
export const CLIPS = ["idle", "walk", "talk", "sweep", "hoe", "carry", "hold", "light", "wake", "sit", "eat", "draw", "feed", "hammer", "weave", "stow"] as const;
export type Clip = (typeof CLIPS)[number];
export const ROWS = FRAMES * CLIPS.length;
/** cycles a second of the clips that stay on the spot; walking clips run at pace / STRIDE */
const RATE: Record<Clip, number> = { idle: 0.22, walk: 1, talk: 0.32, sweep: 0.5, hoe: 0.45, carry: 1, hold: 0.22, light: 0.4, wake: 0.34, sit: 0.3, eat: 0.2, draw: 0.55, feed: 0.4, hammer: 0.75, weave: 0.35, stow: 0.22 };
/** metres covered by one walk cycle at full height: twice the ground a planted foot passes under the hip */
const SWING = 0.36;
export const STRIDE = 4 * 0.93 * Math.sin(SWING);

type Kind = "static" | "legL" | "legR" | "shinL" | "shinR" | "armL" | "armR" | "foreL" | "foreR" | "head" | "torso" | "broom" | "hoe" | "basket" | "load";
type Part = { geo: THREE.BufferGeometry; kind: Kind };
/** which of a person's colours a vertex takes; 0 keeps the vertex colour as it is */
const FIXED = 0, SKIN = 1, HAIR = 2, TOP = 3, BOTTOM = 4;

/** `color` is a plain sRGB hex for FIXED parts, or a grey shade (0..1) that multiplies the person's own colour. */
function tint(g: THREE.BufferGeometry, part: number, color: number) {
  // indexed on purpose: the baked frames hold one column per unique vertex, and a float texture is at most 4096 wide
  g.deleteAttribute("uv");
  // THREE.Color already turns an sRGB hex into linear; converting again here once made every villager near black
  const c = part === FIXED ? new THREE.Color(color) : new THREE.Color().setScalar(color);
  const n = g.getAttribute("position").count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aPart", new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
  return g;
}

/** a tapered limb segment from `a` down to `b`; open ended, since every end sits inside the next piece */
function limb(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, part: number, color: number, sides = 7) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(ra, rb, len, sides, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return tint(g, part, color);
}

function ball(c: THREE.Vector3, r: THREE.Vector3, part: number, color: number, ws = 8, hs = 6) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  g.applyMatrix4(new THREE.Matrix4().compose(c, new THREE.Quaternion(), r));
  return tint(g, part, color);
}

function slab(w: number, h: number, d: number, at: THREE.Vector3, part: number, color: number, rx = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(1, 1, 1)));
  return tint(g, part, color);
}

/** An open skirt that hangs in folds: every other gore is drawn in and shaded, and the hem is darker and uneven. */
function skirt(top: number, hem: number, len: number, gores: number, part: number, shade: number) {
  const g = tint(new THREE.CylinderGeometry(top, hem, len, gores * 2, 1, true), part, shade);
  const pos = g.getAttribute("position"), col = g.getAttribute("color");
  const row = gores * 2 + 1;
  for (let i = 0; i < pos.count; i++) {
    const low = i >= row, inner = (i % row) % 2 === 1;
    if (low) {
      const k = inner ? 0.86 : 1.03;
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) + (inner ? 0.02 : 0), pos.getZ(i) * k);
    }
    const c = shade * (inner ? 0.62 : 1) * (low ? 0.82 : 1);
    col.setXYZ(i, c, c, c);
  }
  g.computeVertexNormals();
  return g;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const HIP = 0.93, KNEE = 0.5, SHOULDER = 1.44, ELBOW = 1.16, WRIST = 0.91, SX = 0.195, HX = 0.092;

/** The parts of one costume at 1.75 m, in metres, facing +z, feet on y = 0. Tools are built around the hands at 0,0,0. */
function parts(c: Costume): Part[] {
  const out: Part[] = [];
  const add = (geo: THREE.BufferGeometry, kind: Kind) => out.push({ geo, kind });
  const LINEN = 0x9c8b6a, WOOD = 0x8a6a42;
  // legs: thigh and shin, a boot over the foot and calf
  for (const [s, leg, shin] of [[-1, "legL", "shinL"], [1, "legR", "shinR"]] as const) {
    const hip = V(s * HX, HIP, 0), knee = V(s * HX * 0.95, KNEE, 0.012), ankle = V(s * HX * 0.9, 0.07, 0);
    // under a long skirt only the shins and boots ever show
    if (c.cut === "tunic") add(limb(hip, knee, 0.08, 0.06, BOTTOM, 1), leg);
    add(limb(knee, ankle, 0.058, 0.044, c.cut === "dress" ? SKIN : BOTTOM, 1), shin);
    if (c.cut !== "dress") add(limb(V(s * HX * 0.93, 0.3, 0.006), ankle, 0.062, 0.05, FIXED, c.boots), shin);
    add(slab(0.09, 0.085, 0.22, V(s * HX * 0.9, 0.043, 0.045), FIXED, c.boots), shin);
  }
  // torso: a tapered body from hip to shoulder, a belt at the waist, and cloth below it
  const lean = c.cut === "cloak" ? 0.12 : 0;
  const body = new THREE.CylinderGeometry(0.168, 0.142, 0.52, 9, 1, true);
  body.scale(1.14, 1, 0.76);
  body.applyMatrix4(new THREE.Matrix4().compose(V(0, 1.19, lean * 0.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, 0, 0)), V(1, 1, 1)));
  add(tint(body, TOP, 1), "torso");
  // the yoke: slopes from the neck out over both shoulder joints, so the arms grow out of the body
  add(ball(V(0, SHOULDER - 0.015, lean * 0.12), V(0.225, 0.075, 0.115), TOP, 1, 8, 4), "torso");
  const belt = new THREE.CylinderGeometry(0.156, 0.158, 0.055, 9, 1, true);
  belt.scale(1.12, 1, 0.82);
  belt.translate(0, 0.965, 0);
  add(tint(belt, FIXED, c.boots), "torso");
  // arms: shoulder cap, upper sleeve, forearm in rolled shirt linen, hand
  for (const [s, arm, fore] of [[-1, "armL", "foreL"], [1, "armR", "foreR"]] as const) {
    const sh = V(s * SX, SHOULDER - 0.01, 0), el = V(s * (SX + 0.02), ELBOW, 0), wr = V(s * (SX + 0.025), WRIST, 0.02);
    add(ball(sh, V(0.06, 0.058, 0.062), TOP, 1, 6, 3), arm);
    add(limb(sh, el, 0.057, 0.048, TOP, 0.94, 6), arm);
    add(limb(V(s * (SX + 0.02), ELBOW + 0.02, 0), wr, 0.044, 0.033, c.cut === "cloak" ? TOP : FIXED, c.cut === "cloak" ? 0.9 : LINEN, 6), fore);
    add(ball(V(s * (SX + 0.027), WRIST - 0.05, 0.028), V(0.032, 0.052, 0.03), SKIN, 0.96, 5, 4), fore);
  }
  if (c.cut === "dress") {
    const sk = skirt(0.155, 0.3, 0.86, 8, BOTTOM, 1);
    sk.scale(1, 1, 0.9);
    sk.translate(0, 0.55, 0);
    add(sk, "static");
    add(slab(0.2, 0.6, 0.012, V(0, 0.66, 0.212), FIXED, LINEN, -0.155), "static");
  } else if (c.cut === "cloak") {
    const sk = skirt(0.19, 0.34, 1.0, 8, TOP, 0.92);
    sk.scale(1, 1, 0.9);
    sk.translate(0, 0.78, -0.03);
    add(sk, "static");
  } else {
    // the tunic's skirt to mid thigh: without it the hips read as a stick figure's
    const sk = skirt(0.158, 0.21, 0.32, 7, TOP, 0.95);
    sk.scale(1.1, 1, 0.86);
    sk.translate(0, 0.8, 0);
    add(sk, "static");
  }
  // neck and head: a head 0.23 m tall on a 1.75 m body is 7.5 heads
  const headY = SHOULDER + 0.165 + lean * 0.12, hz = 0.02 + lean * 0.14;
  add(limb(V(0, SHOULDER - 0.01, 0.01), V(0, headY - 0.07, hz), 0.056, 0.048, SKIN, 0.9, 6), "head");
  add(ball(V(0, headY, hz), V(0.088, 0.115, 0.1), SKIN, 1, 8, 6), "head");
  add(slab(0.022, 0.04, 0.03, V(0, headY - 0.008, hz + 0.1), SKIN, 0.92, -0.25), "head");
  for (const s of [-1, 1]) add(slab(0.02, 0.014, 0.012, V(s * 0.034, headY + 0.022, hz + 0.091), FIXED, 0x1d1712), "head");
  if (c.cut === "cloak") {
    // the hood sits back off the face so the face is seen
    add(ball(V(0, headY + 0.012, hz - 0.045), V(0.122, 0.145, 0.128), TOP, 1, 8, 6), "head");
  } else {
    add(ball(V(0, headY + 0.034, hz - 0.028), V(0.095, 0.1, 0.1), HAIR, 1, 8, 5), "head");
    if (c.cut === "dress") add(ball(V(0, headY + 0.045, hz - 0.125), V(0.046, 0.046, 0.042), HAIR, 0.9, 5, 3), "head");
  }
  if (c.hat === "straw") {
    const brim = new THREE.CylinderGeometry(0.2, 0.215, 0.014, 12, 1);
    brim.translate(0, headY + 0.085, 0.02);
    add(tint(brim, FIXED, 0xb89c5a), "head");
    const crown = new THREE.CylinderGeometry(0.075, 0.1, 0.08, 9, 1);
    crown.translate(0, headY + 0.128, 0.02);
    add(tint(crown, FIXED, 0xa98a4c), "head");
  } else if (c.hat === "cap") {
    add(ball(V(0, headY + 0.075, 0), V(0.104, 0.052, 0.114), BOTTOM, 1, 8, 3), "head");
  }
  // tools, each around the point between the two hands
  add(limb(V(0, 0.34, 0), V(0, -0.86, 0), 0.014, 0.014, FIXED, WOOD, 5), "broom");
  add(limb(V(0, -0.8, 0), V(0, -1.08, 0), 0.035, 0.1, FIXED, 0xb89c5a, 6), "broom");
  add(limb(V(0, 0.3, 0), V(0, -0.98, 0), 0.015, 0.015, FIXED, WOOD, 5), "hoe");
  add(slab(0.13, 0.02, 0.17, V(0, -0.97, -0.08), FIXED, 0x6a6c70, 0.25), "hoe");
  const basket = new THREE.CylinderGeometry(0.19, 0.145, 0.17, 9, 1, true);
  basket.translate(0, -0.01, 0.03);
  add(tint(basket, FIXED, 0x9a7440), "basket");
  add(slab(0.24, 0.02, 0.24, V(0, 0.04, 0.03), FIXED, 0x4a3a26), "basket");
  for (const [x, z, c] of [[-0.06, 0, 0x8a4630], [0.06, 0.04, 0x9a7a3a]] as const) add(ball(V(x, 0.075, 0.03 + z), V(0.066, 0.06, 0.066), FIXED, c, 5, 3), "load");
  return out;
}

type Pose = {
  legL: number; legR: number; kneeL: number; kneeR: number;
  armL: number; armR: number; elbL: number; elbR: number;
  /** how far the arms swing in toward each other */
  hug: number;
  pitch: number; yaw: number; sway: number; bob: number;
  nod: number; turn: number;
  tool?: "broom" | "hoe" | "basket";
  toolTilt: number;
  /** seated: the basket, shrunk to a bowl, is in the left hand, and the skirts lie over the lap */
  seated?: true;
  /** the tool made to another size, held somewhere other than between the hands, or a basket with nothing in it */
  toolSize?: readonly [number, number, number];
  toolAt?: readonly [number, number, number];
  empty?: true;
};

/** how much smaller than the basket the bowl is */
const BOWL = 0.46;

/** One frame of a clip; `ph` runs 0..2π over the clip. Negative x swings a limb forward. */
function poseAt(clip: Clip, ph: number, stride: number): Pose {
  const s = Math.sin(ph), co = Math.cos(ph);
  const p: Pose = { legL: 0, legR: 0, kneeL: 0, kneeR: 0, armL: s * 0.02, armR: -s * 0.02, elbL: -0.16, elbR: -0.16, hug: -0.05, pitch: 0, yaw: 0, sway: s * 0.012, bob: s * 0.004, nod: 0, turn: 0, toolTilt: 0 };
  if (clip === "walk" || clip === "carry") {
    p.legL = -s * SWING * stride;
    p.legR = s * SWING * stride;
    p.kneeL = 0.06 + 0.62 * stride * Math.max(0, co);
    p.kneeR = 0.06 + 0.62 * stride * Math.max(0, -co);
    p.armL = s * 0.42 * stride;
    p.armR = -s * 0.42 * stride;
    p.elbL = p.elbR = -0.32;
    p.bob = Math.abs(co) * 0.022 - 0.012;
    p.sway = s * 0.03;
    p.yaw = s * 0.07;
    p.pitch = 0.04;
  }
  switch (clip) {
    case "talk":
      // one hand makes the point, the weight goes over to the other foot, and the head follows
      p.armR = -0.5 - 0.22 * s;
      p.elbR = -1.15 - 0.4 * Math.sin(ph * 2);
      p.armL = -0.12 - 0.06 * s;
      p.elbL = -0.55;
      p.sway = s * 0.035;
      p.yaw = s * 0.08;
      p.nod = 0.07 * Math.sin(ph * 2);
      p.turn = 0.12 * s;
      break;
    case "sweep":
      p.armL = -0.5;
      p.armR = -0.62;
      p.elbL = -0.35;
      p.elbR = -0.75;
      p.hug = 0.34;
      p.pitch = 0.3;
      p.yaw = s * 0.45;
      p.sway = s * 0.04;
      p.nod = 0.26;
      p.tool = "broom";
      p.toolTilt = -0.3;
      break;
    case "hoe": {
      // up slowly, down fast
      const lift = Math.pow(0.5 - 0.5 * co, 1.6);
      p.armL = p.armR = -0.5 - 1.0 * lift;
      p.elbL = p.elbR = -0.45;
      p.hug = 0.3;
      p.pitch = 0.42 - 0.34 * lift;
      p.legL = -0.16;
      p.legR = 0.14;
      p.kneeL = 0.16;
      p.nod = 0.22 - 0.12 * lift;
      p.sway = 0;
      p.tool = "hoe";
      p.toolTilt = -0.62 - 1.1 * lift;
      break;
    }
    case "wake": {
      // a stretch on the doorstep: both arms up and out and the back arched, then let go
      const up = Math.sin(ph / 2) ** 2;
      p.armR = p.armL = -0.15 - 2.6 * up;
      p.elbR = -0.3 - 0.5 * up;
      p.elbL = -0.3 - 0.75 * up;
      p.pitch = -0.1 * up;
      p.nod = 0.12 - 0.4 * up;
      p.sway = 0;
      break;
    }
    case "light":
      // up on the toes of one reach: the right hand at the lantern, the left steadying, eyes on the wick
      p.armR = -2.75 - 0.05 * s;
      p.elbR = -0.22 - 0.1 * Math.sin(ph * 2);
      p.armL = -0.35;
      p.elbL = -0.7;
      p.pitch = -0.06;
      p.nod = -0.42;
      p.sway = s * 0.01;
      break;
    case "draw":
      // winding a well: both hands round the crank, the back going with them
      p.armL = p.armR = -1.12 - 0.26 * s;
      p.elbL = p.elbR = -0.55 - 0.32 * co;
      p.hug = 0.3;
      p.pitch = 0.16 + 0.1 * s;
      p.nod = 0.12;
      p.sway = 0;
      break;
    case "feed": {
      // a basket on the left hip; the right hand goes in it, and out again in a wide cast
      const cast = Math.max(0, s) ** 0.6;
      p.tool = "basket";
      p.empty = true;
      p.toolSize = [0.8, 0.8, 0.8];
      p.toolAt = [-0.2, 1.06, 0.2];
      p.armL = -0.2;
      p.elbL = -1.25;
      p.armR = -0.35 - 0.75 * cast;
      p.elbR = -1.45 + 1.15 * cast;
      p.yaw = 0.3 - 0.55 * cast;
      p.pitch = 0.14;
      p.nod = 0.26;
      p.sway = 0;
      break;
    }
    case "hammer": {
      // up slowly, down fast; the left hand steadies what is being mended. The mallet is the broom, cut short
      const lift = Math.pow(0.5 - 0.5 * co, 1.7);
      p.armR = -0.6 - 0.95 * lift;
      p.elbR = -0.75 - 0.65 * lift;
      p.armL = -0.8;
      p.elbL = -0.4;
      p.pitch = 0.22 - 0.1 * lift;
      p.nod = 0.24;
      p.sway = 0;
      p.tool = "broom";
      p.toolSize = [0.85, 0.32, 0.85];
      p.toolTilt = -1.3 - 1.0 * lift;
      break;
    }
    case "weave":
      // sat with an empty basket on the lap, one hand holding the rim and the other drawing a withy through
      p.seated = true;
      p.bob = 0.55 - HIP;
      p.legL = p.legR = -1.47;
      p.kneeL = 1.42;
      p.kneeR = 1.34;
      p.tool = "basket";
      p.empty = true;
      p.toolSize = [0.9, 0.9, 0.9];
      p.toolAt = [0, 1.12, 0.33];
      p.armL = -0.5;
      p.elbL = -0.95;
      p.armR = -0.62 - 0.38 * Math.max(0, s);
      p.elbR = -0.95 - 0.55 * Math.max(0, s);
      p.hug = 0.12;
      p.pitch = 0.14;
      p.nod = 0.34 - 0.1 * Math.max(0, s);
      p.sway = 0;
      break;
    case "stow": {
      // a full basket set down with a straight arm and a bent back, looked over, and lifted again
      const down = 0.5 - 0.5 * co;
      p.armL = p.armR = -0.12 - 0.5 * down;
      p.elbL = p.elbR = -1.15 + 0.8 * down;
      p.hug = 0.06;
      p.pitch = 0.72 * down - 0.03;
      p.nod = 0.1 * down;
      p.sway = 0;
      p.tool = "basket";
      break;
    }
    case "sit":
    case "eat": {
      // on a bench 0.47 m up, a bowl in the left hand; the right goes from bowl to mouth, or makes a point
      const up = Math.max(0, s) ** 0.7;
      p.seated = true;
      p.bob = 0.55 - HIP;
      p.legL = p.legR = -1.47;
      p.kneeL = 1.45;
      p.kneeR = 1.36;
      p.armL = -0.42;
      p.elbL = -1.25;
      p.tool = "basket";
      p.toolSize = [BOWL, BOWL, BOWL];
      p.hug = 0.16;
      p.sway = 0;
      if (clip === "eat") {
        p.armR = -0.5 - 0.5 * up;
        p.elbR = -1.25 - 0.95 * up;
        p.pitch = 0.12;
        p.nod = 0.24 - 0.2 * up;
      } else {
        p.armR = -0.55 - 0.25 * s;
        p.elbR = -1.2 - 0.35 * Math.sin(ph * 2);
        p.yaw = 0.06 * s;
        p.turn = 0.35 * s;
        p.nod = 0.06 * Math.sin(ph * 2);
      }
      break;
    }
    case "carry":
    case "hold":
      p.armL = p.armR = -0.12;
      p.elbL = p.elbR = -1.15;
      p.hug = 0.06;
      p.pitch = -0.03;
      p.tool = "basket";
      break;
  }
  return p;
}

const euler = new THREE.Euler();
function rotAbout(p: THREE.Vector3, x: number, y: number, z: number, ax: number, ay: number, az: number) {
  p.x -= x; p.y -= y; p.z -= z;
  p.applyEuler(euler.set(ax, ay, az));
  p.x += x; p.y += y; p.z += z;
}

/** an arm point through elbow and shoulder, before the torso moves; `s` is -1 for the left arm */
function armPoint(p: THREE.Vector3, s: -1 | 1, fore: boolean, k: Pose) {
  if (fore) rotAbout(p, s * (SX + 0.02), ELBOW, 0, s < 0 ? k.elbL : k.elbR, 0, 0);
  rotAbout(p, s * SX, SHOULDER, 0, s < 0 ? k.armL : k.armR, 0, -s * k.hug);
}

/** a skirt's point when its wearer sits: the front lies forward over the thighs, the back stays under them */
function lapPoint(p: THREE.Vector3) {
  const d = HIP - p.y;
  if (d <= 0) return;
  const front = 0.5 + (0.5 * p.z) / Math.max(1e-6, Math.hypot(p.x, p.z));
  p.set(p.x * 0.72, HIP - 0.06 + 0.15 * front, p.z * 0.6 + Math.min(d, 0.34) * front);
}

export type Baked = {
  /** rest geometry: position, normal, color, aPart, indexed */
  geometry: THREE.BufferGeometry;
  /** RGBA32F, one column per vertex and one row per frame */
  vat: THREE.DataTexture;
  triangles: number;
};

/** Build one costume's body and bake every clip's frames. */
export function bakeCostume(c: Costume): Baked {
  const ps = parts(c);
  const scale = c.height / 1.75;
  // positions of the merged geometry are in part order; frames are computed per part, in the same order
  const geos = ps.map((p) => p.geo);
  const merged = mergeGeometries(geos, false)!;
  const pos = merged.getAttribute("position") as THREE.BufferAttribute;
  const n = pos.count;
  if (n > 4096) throw new Error(`crowd body has ${n} vertices; the baked frames take at most 4096`);
  const data = new Float32Array(n * ROWS * 4);
  const tmp = new THREE.Vector3(), hands = new THREE.Vector3(), other = new THREE.Vector3(), size = new THREE.Vector3();
  const stride = c.cut === "cloak" ? 0.7 : 1;
  for (let row = 0; row < ROWS; row++) {
    const k = poseAt(CLIPS[Math.floor(row / FRAMES)], ((row % FRAMES) / FRAMES) * Math.PI * 2, stride);
    armPoint(hands.set(-(SX + 0.027), WRIST - 0.06, 0.03), -1, true, k);
    armPoint(other.set(SX + 0.027, WRIST - 0.06, 0.03), 1, true, k);
    if (k.toolAt) hands.set(...k.toolAt);
    else if (k.tool === "broom" && k.toolSize) hands.copy(other);
    else if (!k.seated) hands.add(other).multiplyScalar(0.5);
    else hands.add(other.set(0.05, 0.04, 0.02));
    let i = 0;
    for (const p of ps) {
      const cnt = p.geo.getAttribute("position").count;
      const tool = p.kind === "broom" || p.kind === "hoe" || p.kind === "basket" || p.kind === "load";
      for (let j = 0; j < cnt; j++, i++) {
        tmp.fromBufferAttribute(pos, i);
        let upper = true;
        switch (p.kind) {
          case "shinL": rotAbout(tmp, -HX, KNEE, 0, k.kneeL, 0, 0); // falls through: the shin follows the thigh
          case "legL": rotAbout(tmp, -HX, HIP, 0, k.legL, 0, 0); upper = false; break;
          case "shinR": rotAbout(tmp, HX, KNEE, 0, k.kneeR, 0, 0); // falls through
          case "legR": rotAbout(tmp, HX, HIP, 0, k.legR, 0, 0); upper = false; break;
          case "armL": case "foreL": armPoint(tmp, -1, p.kind === "foreL", k); break;
          case "armR": case "foreR": armPoint(tmp, 1, p.kind === "foreR", k); break;
          case "head": rotAbout(tmp, 0, SHOULDER, 0, k.nod - k.pitch * 0.5, k.turn - k.yaw * 0.6, 0); break;
          case "static": if (k.seated) lapPoint(tmp); upper = false; break;
          case "broom": case "hoe": case "basket": case "load":
            // a tool nobody is using folds to a point inside the chest
            if (k.tool === p.kind || (p.kind === "load" && k.tool === "basket" && !k.empty)) { if (k.toolSize) tmp.multiply(size.set(...k.toolSize)); rotAbout(tmp, 0, 0, 0, k.toolTilt, 0, 0); tmp.add(hands); } else tmp.set(0, 1.2, 0);
            break;
        }
        if (upper) rotAbout(tmp, 0, HIP, 0, k.pitch, k.yaw, k.sway * 0.5);
        tmp.y += k.bob;
        if (tool && tmp.y < 0.01) tmp.y = 0.01;
        tmp.multiplyScalar(scale);
        const o = (row * n + i) * 4;
        data[o] = tmp.x;
        data[o + 1] = tmp.y;
        data[o + 2] = tmp.z;
        data[o + 3] = 1;
      }
    }
  }
  const rest = merged.clone();
  rest.scale(scale, scale, scale);
  const tex = new THREE.DataTexture(data, n, ROWS, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  for (const g of geos) g.dispose();
  merged.dispose();
  return { geometry: rest, vat: tex, triangles: (merged.index ? merged.index.count : n) / 3 };
}

/** The baked frames as the GPU gets them: half floats, good to a millimetre at a person's size, in half the memory. */
function halve(tex: THREE.DataTexture) {
  const full = tex.image.data as Float32Array, half = new Uint16Array(full.length);
  for (let i = 0; i < full.length; i++) half[i] = THREE.DataUtils.toHalfFloat(full[i]);
  tex.image.data = half;
  tex.type = THREE.HalfFloatType;
  return tex;
}

/** seconds a person takes to go from one clip to the next */
const FADE = 0.35;

/**
 * GLSL for one costume's instanced mesh. aAnim is (phase, first row, cycles a second) of the clip being played and
 * aFrom (first row, cycles a second, time of the change) the one before it: two baked frames of each, blended.
 */
function patch(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }, uniforms: Record<string, THREE.IUniform>) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
      attribute vec3 aAnim;
      attribute vec3 aFrom;
      uniform highp sampler2D uVat;
      uniform float uTime;
      vec3 vatAt(float row, float rate) {
        float cyc = fract(uTime * rate + aAnim.x) * ${FRAMES}.0;
        int f0 = int(floor(cyc)) % ${FRAMES};
        int f1 = (f0 + 1) % ${FRAMES};
        int base = int(row);
        return mix(texelFetch(uVat, ivec2(gl_VertexID, base + f0), 0).xyz, texelFetch(uVat, ivec2(gl_VertexID, base + f1), 0).xyz, fract(cyc));
      }`
    )
    .replace(
      "#include <begin_vertex>",
      `vec3 transformed = vatAt(aAnim.y, aAnim.z);
      float since = (uTime - aFrom.z) / ${FADE};
      if (since < 1.0) transformed = mix(vatAt(aFrom.x, aFrom.y), transformed, smoothstep(0.0, 1.0, since));`
    );
}

/** The person's own colours over the parts that take them (colour pass only). */
function patchOutfit(shader: { vertexShader: string }) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\nattribute float aPart;\nattribute vec3 aSkin;\nattribute vec3 aHair;\nattribute vec3 aTop;\nattribute vec3 aBottom;`)
    .replace(
      "#include <color_vertex>",
      `#include <color_vertex>
      if (aPart > 3.5) vColor.rgb *= aBottom;
      else if (aPart > 2.5) vColor.rgb *= aTop;
      else if (aPart > 1.5) vColor.rgb *= aHair;
      else if (aPart > 0.5) vColor.rgb *= aSkin;`
    );
}

export type Person = { x: number; z: number; y: number; yaw: number; scale: number; clip: Clip; phase: number; show: boolean; outfit: Outfit };

const UP = new THREE.Vector3(0, 1, 0);

/** One costume's instanced mesh and the buffers its people write each frame. */
export class CrowdBatch {
  readonly mesh: THREE.InstancedMesh;
  private anim: THREE.InstancedBufferAttribute;
  private from: THREE.InstancedBufferAttribute;
  private uniforms: Record<string, THREE.IUniform>;
  private baked: Baked;
  private mat: THREE.MeshStandardMaterial;
  private depth: THREE.MeshDepthMaterial | null = null;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private at = new THREE.Vector3();
  private size = new THREE.Vector3();
  private last: (Clip | null)[];
  private lastSpeed: Float32Array;
  private dirtyAnim = false;
  /** Low: the people showing this frame, so the batch is skipped when all of them are out of view */
  private shown = new THREE.Box3();

  readonly count: number;

  constructor(costume: Costume, people: Outfit[], shadows: boolean) {
    const count = people.length;
    this.count = count;
    this.baked = bakeCostume(costume);
    halve(this.baked.vat);
    this.uniforms = { uVat: { value: this.baked.vat }, uTime: { value: 0 } };
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0, side: THREE.DoubleSide });
    this.mat.onBeforeCompile = (s) => {
      patch(s, this.uniforms);
      patchOutfit(s);
    };
    this.mat.customProgramCacheKey = () => "crowd-vat2";
    const geo = this.baked.geometry;
    this.mesh = new THREE.InstancedMesh(geo, this.mat, count);
    this.mesh.name = "crowd";
    this.mesh.frustumCulled = !shadows;
    this.mesh.boundingSphere = new THREE.Sphere();
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const c = new THREE.Color();
    for (const [name, key] of [["aSkin", "skin"], ["aHair", "hair"], ["aTop", "top"], ["aBottom", "bottom"]] as const) {
      const col = new Float32Array(count * 3);
      people.forEach((o, i) => c.set(o[key]).toArray(col, i * 3));
      geo.setAttribute(name, new THREE.InstancedBufferAttribute(col, 3));
    }
    this.anim = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.from = new THREE.InstancedBufferAttribute(new Float32Array(count * 3).fill(-9), 3);
    this.anim.setUsage(THREE.DynamicDrawUsage);
    this.from.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aAnim", this.anim);
    geo.setAttribute("aFrom", this.from);
    this.last = new Array(count).fill(null);
    this.lastSpeed = new Float32Array(count).fill(NaN);
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = false;
    if (shadows) {
      this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      this.depth.onBeforeCompile = (s) => patch(s, this.uniforms);
      this.depth.customProgramCacheKey = () => "crowd-vat2-depth";
      this.mesh.customDepthMaterial = this.depth;
    }
    this.mesh.count = 0;
  }

  /** write person `i` (0-based within this batch) */
  set(i: number, p: Person, walkSpeed: number) {
    const s = p.show ? p.scale : 0;
    this.q.setFromAxisAngle(UP, p.yaw);
    this.m.compose(this.at.set(p.x, p.y, p.z), this.q, this.size.set(s, s, s));
    this.mesh.setMatrixAt(i, this.m);
    if (p.show) this.shown.expandByPoint(this.at.set(p.x, p.y + 1, p.z));
    const walks = p.clip === "walk" || p.clip === "carry";
    // rewrite on pace change too: members move at their own speed (and faster
    // stepping aside), and a fixed cycle rate makes their feet slide
    if (this.last[i] === p.clip && (!walks || this.lastSpeed[i] === walkSpeed)) return;
    const now = this.uniforms.uTime.value as number;
    const rate = walks ? walkSpeed / (STRIDE * p.scale) : RATE[p.clip];
    let phase = p.phase;
    if (this.last[i] !== p.clip) {
      // the clip before this one carries on under the fade
      if (this.last[i]) this.from.setXYZ(i, this.anim.getY(i), this.anim.getZ(i), now);
      this.last[i] = p.clip;
      // a stretch is done once, from its beginning; the rest are loops anybody can be anywhere in
      if (p.clip === "wake") phase = 1 - ((now * rate) % 1);
    } else {
      // same clip at a new rate: move the phase so the stride does not jump
      phase = (this.anim.getX(i) + now * (this.anim.getZ(i) - rate)) % 1;
      if (phase < 0) phase += 1;
    }
    this.lastSpeed[i] = walkSpeed;
    this.anim.setXYZ(i, phase, CLIPS.indexOf(p.clip) * FRAMES, rate);
    this.dirtyAnim = true;
  }

  flush(time: number, used: number) {
    this.uniforms.uTime.value = time;
    this.mesh.count = used;
    this.shown.getBoundingSphere(this.mesh.boundingSphere!);
    this.mesh.boundingSphere!.radius += 2.5; // room for the bodies themselves
    this.shown.makeEmpty();
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.dirtyAnim) this.anim.needsUpdate = this.from.needsUpdate = true;
    this.dirtyAnim = false;
  }

  get triangles() {
    return this.baked.triangles;
  }

  dispose(defer?: DisposeLater) {
    const dispose = (r: { dispose: () => void }) => (defer ? defer(r) : r.dispose());
    this.mesh.parent?.remove(this.mesh);
    dispose(this.baked.geometry);
    dispose(this.baked.vat);
    dispose(this.mat);
    if (this.depth) dispose(this.depth);
    dispose(this.mesh);
  }
}
