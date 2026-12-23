/**
 * The spoil tub on the Lanternvein rails. It rolls up to the seam being worked; every seam broken throws its waste rock
 * in; the fifth load fills it, and it runs to the nearer of the two tips (seam-line.ts), is turned over there in sight, and
 * comes back empty: the galleries have one heap and the deep seams another, each higher by every tub hauled to it. What a seam pays goes to the bag as ever: this is the stone around it, and only a picture, each player's own and kept on the device.
 */
import * as THREE from "three";
import { ORES, type Ore } from "../data/mining.ts";
import { tag } from "../engine/tag.ts";
import type { Colliders } from "./collide";
import { lowLine } from "./seam-low.ts";
import { deepLine, HEAP, railAt, SPOIL, tipOf, TIPS } from "./seam-line.ts";
import { noteTub, tubNote, whose } from "./seam-memory.ts";
import { facets, now } from "./seam-rock.ts";
import { haltSigns, PULL } from "./seam-halts.ts";
import { ENDS, mates, rides, ROLL, type Seat } from "./seam-ride.ts";
import { tubSound, type Voice } from "./seam-sound.ts";
import { TUB_MESH } from "./seam-tub-mesh.ts";

export const FULL = 5;
const BESIDE = 1.6, WHEEL = 0.17;
/** Seconds a load is in the air, first piece to last, and how long a full tub waits before it goes. */
export const THROWN = 1.15;
const REST = 0.7;
/** At the tip: when the box starts over, when it is right over, when it starts back, and when it is down again. */
const OVER = [0.35, 1.15, 2.1, 2.9];

/** Where the tub waits for a seam: a little toward the mouth of it, on the rails and out of the miner's way. */
export const berth = (z: number) => Math.max(ENDS[0], Math.min(ENDS[1], z - BESIDE));

/** The same for a tub at `from`: one that comes from deeper in stops on that side, and never rolls through whoever is at work. */
export const beside = (from: number, z: number) => (from > z ? Math.min(ENDS[1], z + BESIDE) : berth(z));

/** One step along the rails toward `goal`: gathers way, and brakes in time to stop there. */
export function roll(z: number, v: number, goal: number, dt: number, fast = ROLL): [number, number] {
  const away = goal - z, brake = Math.sqrt(2 * PULL * Math.abs(away)) * Math.sign(away);
  const want = Math.abs(brake) < fast ? brake : fast * Math.sign(away);
  const next = v + Math.max(-PULL * 1.5 * dt, Math.min(PULL * 1.5 * dt, want - v)), to = z + next * dt;
  return Math.abs(away) < 0.03 || (goal - to) * away <= 0 ? [goal, 0] : [to, next];
}

/** What the tub is to whoever walks into it, as lines your own width is kept off: down the middle, down each side, and from
 *  the sides to a prow at each end, so that a rolling tub has no flat face to carry you along on. In this order (seam-low.ts). */
const HULL = [[0, -0.98, 0, 0.98], [-0.41, -0.74, -0.41, 0.74], [0.41, -0.74, 0.41, 0.74], ...[-1, 1].flatMap((e) => [-0.41, 0.41].map((x) => [0, e * 0.98, x, e * 0.74]))];

const PIECES = 6;
type Load = { ore: Ore; from: THREE.Vector3 | null };

/** One tub in the scene, standing on the rails, and what its shader is told. */
function tubMesh(root: THREE.Object3D, ground: (x: number, z: number) => number, ox: number, shape?: THREE.BufferGeometry) {
  const geo = shape ?? tubShape();
  const uTub = { value: new THREE.Vector4() }; // how far the wheels have turned, loads, seconds since the last was thrown, sway
  const uTip = { value: new THREE.Vector3(0, 0, 1) }; // how far over the box is, seconds since it started over, and to which side
  const uFrom = { value: new THREE.Vector3() };
  const uOres = { value: Array.from({ length: FULL }, () => new THREE.Color()) };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTub, uTip, uFrom, uOres });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
  attribute vec4 aPart;
  uniform vec4 uTub; uniform vec3 uTip, uFrom, uOres[${FULL}];
  varying vec3 vSpoil;
  // turned over sideways, on the edge nearest the heap
  vec3 over(vec3 p) { float c = cos(uTip.x), s = sin(uTip.x); vec2 edge = vec2(uTip.z * 0.5, 0.42), q = p.xy - edge; return vec3(edge + vec2(c * q.x + s * q.y, c * q.y - s * q.x), p.z); }
  vec3 about(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  vSpoil = vec3(1.0);
  if (aPart.w > 9.5) {
    float load = floor((aPart.w - 9.9) / ${PIECES}.0), piece = aPart.w - 10.0 - load * ${PIECES}.0, size = step(load + 0.5, uTub.y);
    vec3 at = aPart.xyz, shape = position - aPart.xyz;
    // waste rock, with a little of the ore left in it
    vSpoil = piece > 3.5 ? uOres[int(load + 0.5)] : ${SPOIL} * (0.8 + 0.09 * piece);
    if (abs(load + 1.0 - uTub.y) < 0.5) {
      // the last load is thrown over piece by piece, and drops in from above
      float t = (uTub.z - 0.07 * piece) / 0.8, fly = clamp(t, 0.0, 1.0);
      at = mix(uFrom + vec3(fract(piece * 0.618) - 0.5, 0.3 * fract(piece * 0.37), fract(piece * 0.79) - 0.5), at, fly);
      at.y += 4.0 * fly * (1.0 - fly) * 1.3;
      shape = about(shape, (1.0 - fly) * (6.0 + piece));
      size *= step(0.0, t);
    }
    if (uTip.y > 0.0) {
      // it slides out over the low edge, the top of it first
      float t = clamp((uTip.y - 0.45 - 0.07 * (4.0 - load) - 0.03 * piece) / 0.55, 0.0, 1.0);
      vec3 heap = vec3(uTip.z * (1.75 + 1.1 * fract(piece * 0.618 + load * 0.31)), 0.35, 1.5 * (fract(piece * 0.37 + load * 0.23) - 0.5));
      at = mix(over(at), heap, t);
      at.y += 1.4 * t * (1.0 - t);
      shape = about(shape, t * (3.0 + piece));
      size *= 1.0 - smoothstep(1.35, 1.75, uTip.y);
    }
    transformed = at + shape * size;
  } else if (aPart.w > 0.5 && aPart.w < 4.5) transformed = aPart.xyz + about(position - aPart.xyz, uTub.x);
  // the box rides on its wheels: it rocks as rock lands in it, and as it starts and stops
  if (aPart.w < 0.5 || (aPart.w > 9.5 && transformed.y < 1.6)) transformed.xy += vec2(uTub.w * 0.35 * (transformed.y - 0.4), -0.25 * abs(uTub.w));
  if (aPart.w < 0.5) transformed = over(transformed);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpoil;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb *= vSpoil;");
  };
  const mesh = tag(new THREE.Mesh(geo, mat), "prop");
  mesh.name = "spoil-tub";
  mesh.receiveShadow = true;
  root.add(mesh);
  /** Stands it at `z`; gives where that is, and how the rails run there. */
  const put = (z: number) => {
    const { x, yaw } = railAt(z), y = ground(ox + x, z);
    mesh.position.set(ox + x, y, z);
    mesh.rotation.set(Math.atan2(ground(ox + x, z - 0.5) - ground(ox + x, z + 0.5), 1), yaw, 0, "YXZ");
    return { x: ox + x, yaw };
  };
  return { mesh, geo, uTub, uTip, uFrom, uOres, put };
}

function tubShape() {
  const { position, color, lump } = facets(TUB_MESH), geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geo.setAttribute("aPart", new THREE.BufferAttribute(lump, 4)); // the point it moves about; 0 the box, 1 to 4 wheels, 5 the frame, from 10 on the spoil
  geo.computeVertexNormals();
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 4.5); // room for a load in the air
  return geo;
}

export function spoilTub(root: THREE.Object3D, ground: (x: number, z: number) => number, ox: number, col?: Colliders, voice?: Voice & Partial<Seat>) {
  const own = tubMesh(root, ground, ox), { mesh, uTub, uTip, uFrom, uOres } = own;
  const line = deepLine(root, ground, ox, col), sound = voice && tubSound(voice, mesh.position);
  // solid, and it moves; a little off the middle, so that it puts you off toward the open gallery
  const solid = col ? HULL.map(([x0, z0, x1, z1]) => (
    { x: (x0 + x1) / 2 - 0.02, z: (z0 + z1) / 2, turn: Math.atan2(x1 - x0, z1 - z0), half: Math.hypot(x1 - x0, z1 - z0) / 2, line: lowLine(col, ox, 42, 48, () => !ride?.up()) })) : [];
  let z = berth(12), v = 0, goal = z, next = z, out = false, thrown = 60, last = 0, turned = 0, owner: string | null = null, face: number | null = null;
  // `next` is where it is wanted when it comes back
  let loads: Ore[] = [], due: Load[] = [], heaps: Ore[][] = TIPS.map(() => []), tip = 0, tipping = 0;
  // how far up the top of the heap is; a full one is trodden down while the next tub is on its way, so that every tub raises it
  let risen = 1, trodden: Ore[] | null = null, fast = ROLL;
  const keep = () => noteTub({ z: next, face: face ?? undefined, heap: heaps[1], upper: heaps[0], loads: [...(out ? [] : loads), ...due.map((d) => d.ore)] });
  const place = () => {
    const { x, yaw } = own.put(z);
    // a little off its middle, so that a rolling tub shoulders you toward the open gallery and does not carry you along
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const l of solid) l.line.set(x + l.x * c + l.z * s, z - l.x * s + l.z * c, yaw + l.turn, l.half);
  };
  const take = ({ ore, from }: Load) => {
    uOres.value[loads.length].set(ORES[ore].color).multiplyScalar(1.15);
    loads.push(ore);
    // one that broke as the tub was ridden away is simply in it: nothing is thrown the length of the mine
    if (!from || Math.abs(from.z - z) > 6) return;
    thrown = 0;
    mesh.updateWorldMatrix(true, false);
    uFrom.value.copy(mesh.worldToLocal(from.clone())).clampLength(0, 6);
  };
  const show = () => uTub.value.set(turned, loads.length, thrown, thrown < 3 ? 0.09 * Math.sin((thrown - 0.75) * 17) * Math.exp(-3.5 * Math.abs(thrown - 0.75)) * (thrown > 0.7 ? 1 : 0) : 0);
  place();

  const idle = () => z === goal && v === 0 && !out && !due.length && loads.length < FULL && thrown > THROWN;
  const ride = voice?.stops ? rides(voice as Voice & Seat, voice.players, ground, ox, {
    z: () => z, speed: () => v, idle, still: () => z === goal && v === 0,
    drive(to, speed) {
      goal = to; fast = speed;
      // noted as it goes, so that a reload finds it near where it was
      if (Math.abs(z - next) > 8) { next = z; keep(); }
    },
    leave() {
      next = goal = Math.max(ENDS[0], Math.min(ENDS[1], z + Math.sign(v) * v * v / (2 * PULL)));
      fast = ROLL;
      keep();
    },
    step: (surface) => sound?.foot(surface),
    heaped: (i) => heaps[i].length > 0,
  }) : null;
  const others = voice?.players && mates(voice.players, ground, ox, () => {
    const { mesh, uTub, put } = tubMesh(root, ground, ox, own.geo);
    uTub.value.z = 60;
    return { mesh, put(z) { uTub.value.x = z / WHEEL; put(z); } };
  });

  const signs = ride && haltSigns(root, ground, ox, col);

  /** Every frame. */
  const tick = () => {
    const t = now(), dt = Math.min(0.25, Math.max(0, t - last));
    // the mine stands still while its player is elsewhere, and whoever left it left the tub
    if (last && t - last > 1) ride?.drop();
    last = t;
    others?.();
    if (voice?.held && ride?.up()) return;
    if (owner !== whose()) ride?.drop(true);
    ride?.push(dt);
    move(dt);
    ride?.carry(dt);
    if (ride) signs?.light(ride.bound(), dt);
  };
  /** Does nothing at all while the tub stands idle. */
  const move = (dt: number) => {
    // the mine outlives a trip to the title, so whoever comes back may be somebody else, with a tub and a heap of their own
    if (owner !== whose()) {
      // by now the character is known: the tub is where they left it, with what they had put in it
      owner = whose();
      const note = tubNote() ?? { z: berth(12), loads: [], heap: [], upper: [] };
      face = note.face ?? null;
      loads = []; v = tipping = 0; out = false; thrown = 60; risen = 1; trodden = null;
      uTip.value.set(0, 0, 1);
      z = goal = next = berth(note.z + BESIDE);
      const ores = note.loads.filter((o): o is Ore => o in ORES);
      for (const ore of ores.slice(0, FULL)) take({ ore, from: null });
      due = ores.slice(FULL, FULL * 2).map((ore) => ({ ore, from: null }));
      heaps = [note.upper, note.heap].map((ores) => ores.filter((o): o is Ore => o in ORES).slice(0, HEAP));
      heaps.forEach((heap, i) => line.heap(i, heap));
      place();
      show();
    }
    const still = z === goal && v === 0;
    if (still && thrown > 3 && !out && !due.length && loads.length < FULL) return;
    if (loads.length && thrown < 0.75 && thrown + dt >= 0.75) sound?.land(loads.length);
    thrown += dt;
    if (out && trodden) {
      line.heap(tip, trodden, risen = Math.max(0, risen - dt / 1.6));
      if (!risen) trodden = null;
    }
    if (!still) {
      const was = z;
      [z, v] = roll(z, v, goal, dt, fast);
      turned += (z - was) / WHEEL;
      place();
      sound?.roll(was, z, v, loads.length / FULL);
    } else if (ride?.up()) {
      // nothing is thrown at whoever stands on it
    } else if (out && trodden) {
      // it stands at the tip until there is room on the heap
    } else if (out && tipping < OVER[3]) {
      // over it goes, and the heap comes up as the rock lands
      sound?.tip(tipping, tipping + dt);
      tipping += dt;
      const s = THREE.MathUtils.smoothstep;
      uTip.value.set(TIPS[tip].side * 1.75 * (s(tipping, OVER[0], OVER[1]) - s(tipping, OVER[2], OVER[3])), Math.max(1e-3, tipping - OVER[0]), TIPS[tip].side);
      line.heap(tip, heaps[tip], s(tipping, 1.1, 2));
    } else if (out) {
      // empty
      tipping = 0;
      uTip.value.set(0, 0, 1);
      out = false;
      loads = [];
      if (face !== null) next = beside(z, face);
      goal = next;
      keep();
    } else if (loads.length >= FULL) {
      if (thrown > THROWN + REST) {
        out = true;
        tip = tipOf(face ?? next + BESIDE);
        goal = TIPS[tip].z;
        const heap = heaps[tip];
        trodden = heap.length < HEAP ? null : heap;
        risen = trodden ? 1 : 0;
        heaps[tip] = [...heap.slice(0, HEAP - 1), loads[FULL - 1]];
        keep();
      }
    } else if (due.length && thrown > THROWN) take(due.shift()!);
    show();
  };
  return {
    mesh, line: line.mesh, signs: ride && signs && { mesh: signs.mesh, lit: signs.lit, bound: ride.bound }, tick,
    /** A blow lands on the seam at `at`: the tub is wanted beside it. */
    come(at: number) {
      const was = next;
      face = at;
      if (ride?.up()) return;
      next = beside(z, at);
      if (!out && loads.length < FULL) goal = next;
      if (next !== was) keep();
    },
    /** The seam at this point broke: its waste goes in when the tub is there to take it. */
    load(ore: Ore, x: number, y: number, at: number) { due.push({ ore, from: new THREE.Vector3(x, y, at) }); keep(); },
    /** For the tests and the filming script. */
    state: () => ({ z, goal, loads: loads.length, due: due.length, out, heap: line.height(1), upper: line.height(0) }),
  };
}
