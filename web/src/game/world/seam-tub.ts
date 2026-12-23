/**
 * The spoil tub on the Lanternvein rails. It rolls up to the seam being worked; every seam broken throws its waste rock
 * in; the fifth load fills it, and it runs out to daylight, is tipped, and comes back empty. Full from the deep seams it
 * goes to the tip on the deep line instead (seam-line.ts), and is turned over in sight. What a seam pays goes to the bag as ever: this is the stone around it, and only a picture, each player's own and kept on the device.
 */
import * as THREE from "three";
import { ORES, type Ore } from "../data/mining.ts";
import { tag } from "../engine/tag.ts";
import { DEEP, deepLine, HEAP, railAt, SIDE, SPOIL, TIP } from "./seam-line.ts";
import { noteTub, tubNote } from "./seam-memory.ts";
import { facets, now } from "./seam-rock.ts";
import { TUB_MESH } from "./seam-tub-mesh.ts";

export const FULL = 5;
const DAYLIGHT = -1.6, BESIDE = 1.6, WHEEL = 0.17;
const FAST = 5.5, PULL = 3.2;
/** Seconds a load is in the air, first piece to last, and how long a full tub waits before it goes. */
export const THROWN = 1.15;
const REST = 0.7;
/** At the deep tip: when the box starts over, when it is right over, when it starts back, and when it is down again. */
const OVER = [0.35, 1.15, 2.1, 2.9];

/** Where the tub waits for a seam: a little toward the mouth of it, on the rails and out of the miner's way. */
export const berth = (z: number) => Math.max(4, Math.min(83.6, z - BESIDE));

/** One step along the rails toward `goal`: gathers way, and brakes in time to stop there. */
export function roll(z: number, v: number, goal: number, dt: number): [number, number] {
  const away = goal - z, brake = Math.sqrt(2 * PULL * Math.abs(away)) * Math.sign(away);
  const want = Math.abs(brake) < FAST ? brake : FAST * Math.sign(away);
  const next = v + Math.max(-PULL * 1.5 * dt, Math.min(PULL * 1.5 * dt, want - v)), to = z + next * dt;
  return Math.abs(away) < 0.03 || (goal - to) * away <= 0 ? [goal, 0] : [to, next];
}

const PIECES = 6;
type Load = { ore: Ore; from: THREE.Vector3 | null };

export function spoilTub(root: THREE.Object3D, ground: (x: number, z: number) => number, ox: number) {
  const { position, color, lump } = facets(TUB_MESH), geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geo.setAttribute("aPart", new THREE.BufferAttribute(lump, 4)); // the point it moves about; 0 the box, 1 to 4 wheels, 5 the frame, from 10 on the spoil
  geo.computeVertexNormals();
  const uTub = { value: new THREE.Vector4() }; // how far the wheels have turned, loads, seconds since the last was thrown, sway
  const uTip = { value: new THREE.Vector2() }; // how far over the box is, and seconds since it started over
  const uFrom = { value: new THREE.Vector3() };
  const uOres = { value: Array.from({ length: FULL }, () => new THREE.Color()) };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTub, uTip, uFrom, uOres });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
  attribute vec4 aPart;
  uniform vec4 uTub; uniform vec2 uTip; uniform vec3 uFrom, uOres[${FULL}];
  varying vec3 vSpoil;
  // turned over sideways, on the edge nearest the heap
  vec3 over(vec3 p) { float c = cos(uTip.x), s = sin(uTip.x); vec2 edge = vec2(${SIDE}.0 * 0.5, 0.42), q = p.xy - edge; return vec3(edge + vec2(c * q.x + s * q.y, c * q.y - s * q.x), p.z); }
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
      vec3 heap = vec3(${SIDE}.0 * (1.75 + 1.1 * fract(piece * 0.618 + load * 0.31)), 0.35, 1.5 * (fract(piece * 0.37 + load * 0.23) - 0.5));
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
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 4.5); // room for a load in the air
  root.add(mesh);

  const line = deepLine(root, ground, ox);
  let z = berth(12), v = 0, goal = z, next = z, out = false, thrown = 60, last = 0, turned = 0, asked = false;
  // `next` is where it is wanted when it comes back
  let loads: Ore[] = [], due: Load[] = [], heap: Ore[] = [], tipping = 0, risen = 1;
  const keep = () => noteTub({ z: next, heap, loads: [...(out ? [] : loads), ...due.map((d) => d.ore)] });
  const place = () => {
    const { x, yaw } = railAt(z), y = ground(ox + x, z);
    mesh.position.set(ox + x, y, z);
    mesh.rotation.set(Math.atan2(ground(ox + x, z - 0.5) - ground(ox + x, z + 0.5), 1), yaw, 0, "YXZ");
  };
  const take = ({ ore, from }: Load) => {
    uOres.value[loads.length].set(ORES[ore].color).multiplyScalar(1.15);
    loads.push(ore);
    if (!from) return;
    thrown = 0;
    mesh.updateWorldMatrix(true, false);
    uFrom.value.copy(mesh.worldToLocal(from.clone())).clampLength(0, 6);
  };
  const show = () => uTub.value.set(turned, loads.length, thrown, thrown < 3 ? 0.09 * Math.sin((thrown - 0.75) * 17) * Math.exp(-3.5 * Math.abs(thrown - 0.75)) * (thrown > 0.7 ? 1 : 0) : 0);
  place();

  /** Every frame. Does nothing at all while the tub stands idle. */
  const tick = () => {
    const t = now(), dt = Math.min(0.25, Math.max(0, t - last));
    last = t;
    if (!asked) {
      // by now the character is known: the tub is where they left it, with what they had put in it
      asked = true;
      const note = tubNote();
      if (note) {
        z = goal = next = berth(note.z + BESIDE);
        const ores = note.loads.filter((o): o is Ore => o in ORES);
        for (const ore of ores.slice(0, FULL)) take({ ore, from: null });
        due = ores.slice(FULL, FULL * 2).map((ore) => ({ ore, from: null }));
        heap = note.heap.filter((o): o is Ore => o in ORES).slice(0, HEAP);
        line.heap(heap);
        place();
        show();
      }
    }
    const still = z === goal && v === 0;
    if (still && thrown > 3 && !out && !due.length && loads.length < FULL) return;
    thrown += dt;
    if (!still) {
      const was = z;
      [z, v] = roll(z, v, goal, dt);
      turned += (z - was) / WHEEL;
      place();
    } else if (out && goal === TIP && tipping < OVER[3]) {
      // over it goes, and the heap comes up as the rock lands
      tipping += dt;
      const s = THREE.MathUtils.smoothstep;
      uTip.value.set(SIDE * 1.75 * (s(tipping, OVER[0], OVER[1]) - s(tipping, OVER[2], OVER[3])), Math.max(1e-3, tipping - OVER[0]));
      line.heap(heap, Math.max(risen, s(tipping, 1.1, 2)));
    } else if (out) {
      // empty, out in the daylight or at the tip
      tipping = 0;
      uTip.value.set(0, 0);
      out = false;
      loads = [];
      goal = next;
    } else if (loads.length >= FULL) {
      if (thrown > THROWN + REST) {
        out = true;
        goal = next < DEEP - BESIDE ? DAYLIGHT : TIP;
        if (goal === TIP) {
          risen = heap.length < HEAP ? 0 : 1;
          heap = [...heap.slice(0, HEAP - 1), loads[FULL - 1]];
        }
        keep();
      }
    } else if (due.length && thrown > THROWN) take(due.shift()!);
    show();
  };
  return {
    mesh, line: line.mesh, tick,
    /** A blow lands on the seam at `at`: the tub is wanted beside it. */
    come(at: number) { next = berth(at); if (!out && loads.length < FULL) goal = next; },
    /** The seam at this point broke: its waste goes in when the tub is there to take it. */
    load(ore: Ore, x: number, y: number, at: number) { due.push({ ore, from: new THREE.Vector3(x, y, at) }); keep(); },
    /** For the tests and the filming script. */
    state: () => ({ z, goal, loads: loads.length, due: due.length, out, heap: line.height() }),
  };
}
