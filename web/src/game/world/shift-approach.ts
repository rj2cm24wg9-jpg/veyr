import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BOSSES } from "../data/bosses";
import { mineCenter } from "../data/mining";
import { ZONES } from "../data/zones";
import { Decal } from "../engine/fx";
import { loadModel } from "../engine/models";
import { tag } from "../engine/tag";
import { mineFloor } from "./mineLayout";
import { BELL, CRANKS, DEEP_STEP, DIAL, EDGE, LANDING, LINE, MARKS, MOUTH_STEP, POSTS, SHAFT, SIGNS, Blows, ShaftRun, TIP, TREADLE, along, blow, needle, under } from "./shift-approach-run";
import { LIFT } from "../systems/shift-lift.ts";
import type { ZoneBuild, ZoneEnv } from "./zone";
import { buildMine } from "./zones/mine";

/**
 * The way down to the Shift Below. While Bram stands, the lift at the old landing is on the floor with his roots round it
 * and the haulage line is dark. Once he has fallen the roots let go, and the cable runs with nobody at the crank: its
 * lamps wake ahead of you from the mouth, with a glimmer running along them the way to go and the same sign by them as at
 * Bram's own door (warden-door.ts), and at the landing three bells ring and an empty cage comes down on the red
 * ring, as it will in the fight. Then it goes up by itself, and rings again: while it is down or rising the ring is green and
 * shrinks with the time that is left to cross in, and whoever goes over it unhurt has the measure of it: it comes to rest.
 * Stand to a hand crank while they ring and it is pinned where it hangs, for one to hold and another to go under.
 * As it lands it jams, and its axle glows: step in, strike it while it does, and be out again before the bells. Those blows
 * are your own practice (Blows) while a friend is down here, because their game would not know of them. Alone, the cage
 * answers: each shoves it over on its axle, and the last breaks it loose. It leaps, shaking, and the ring fills with red: be
 * out before it slams down, and gold runs up the line.
 * Step back over the painted line during the bells, which shows green, and it is called off; walk
 * away over it afterwards and it is hauled up, to ring again when you return. Or stay, and stand on the treadle: your weight
 * winds it up, and if nobody was under it when it fell, gold runs up the whole line and burns there until it rings again.
 * A friend who comes in late finds it as you have it (ShaftRun.note).
 * Once Mara has heard of it (systems/shift-lift.ts) it can be ridden: down from the dial, up from the cage. Where the rider
 * stands tells every client, so a friend sees the cage carry them.
 *
 * It wraps the mine's own builder and changes nothing in it. The rules are in shift-approach-run.ts. It saves nothing: it
 * reads the world's flag for Bram. When the Shift Below itself is registered it comes up at this very spot, so then this
 * leaves the landing to it and keeps only the lamps that lead there.
 */

const X = ZONES.mine.ox;
const MODEL = "/models/shared_shift_cage_a.glb"; // Blender, scripts/shift-below/make_shift_cage.py
const DRESSING = "/models/shared_shift_landing_a.glb"; // Blender, scripts/shift-approach/make_shift_landing.py
const AXLE = "/models/shared_shift_axle_a.glb"; // the same script
export const SIGN = "/models/shared_shift_sign_a.glb"; // the same script
const GOLD = 0xffc35a;
const DUST = 0xb89a80;
const SAFE = 0x4fbf9a; // the fight's own ring to stand in: here, one you may cross
const DANGER = 0xd8452a; // the red the coach teaches, and the fight's own
const CAGE_H = 2.73;
const PEAL = [330, 415, 494, 659] as const; // a clean lift

/** What a part of the line does (STILL hangs with the cable and shakes with it, STEADY does not), besides the lamps along it (above 0: the share of the line it waits for). */
const STILL = 0, ROOT = -1, SAP = -2, NEEDLE = -3, SIGNAL = -4, BELLS = -5, BACK = -6, STUB = -7, STEADY = -8, PLATE = -9, CALL = -10, CABLE = -11;

/** Boxes and tubes in one mesh, each part with what it does. */
class Line {
  private pos: number[] = [];
  private col: number[] = [];
  private at: number[] = [];
  private c = new THREE.Color();
  add(g: THREE.BufferGeometry, color: number, at: number) {
    const f = g.index ? g.toNonIndexed() : g;
    f.computeVertexNormals();
    const p = f.getAttribute("position"), n = f.getAttribute("normal");
    this.c.setHex(color);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      // painted light from above: nothing down here casts it
      const k = at > 0 ? 1 : 0.55 + 0.45 * n.getY(i);
      this.col.push(this.c.r * k, this.c.g * k, this.c.b * k);
      this.at.push(at);
    }
  }
  /** A painted piece from the kit. Nothing down here lights this mesh, so its paint is lifted and shaded from above and in front. */
  piece(src: THREE.BufferGeometry, m: THREE.Matrix4, at: number, lift = 1.5) {
    const g = (src.index ? src.toNonIndexed() : src.clone()).applyMatrix4(m);
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), c = g.getAttribute("color");
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      const k = lift * (0.5 + 0.32 * n.getY(i) + 0.18 * Math.abs(n.getX(i)) + 0.12 * Math.max(0, -n.getZ(i)));
      this.col.push(c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
      this.at.push(at);
    }
    g.dispose();
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aAt", new THREE.Float32BufferAttribute(this.at, 1));
    return g;
  }
}

const tube = (pts: THREE.Vector3[], r: number, sides = 5, steps = pts.length * 3) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps, r, sides);
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** The lift's dial at the mouth: two posts, a plate, a bone face with its marks, the needle, and a signal lamp under a hood. */
function drawDial(line: Line) {
  const f = mineFloor(DIAL.x, DIAL.z), at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(X + DIAL.x + x, f + y, DIAL.z + z);
  const wood = 0x6b4a36, iron = 0x3a3130, y = 1.62;
  for (const s of [-1, 1]) line.add(at(new THREE.BoxGeometry(0.13, 2.3, 0.13), s * 0.62, 1.1, 0.06), wood, STILL);
  line.add(at(new THREE.BoxGeometry(1.62, 0.12, 0.3), 0, 2.28, 0), wood, STILL);
  line.add(at(new THREE.BoxGeometry(1.16, 1.12, 0.07), 0, y, 0.02), 0x4b3427, STILL);
  line.add(at(new THREE.CylinderGeometry(DIAL.r + 0.05, DIAL.r + 0.05, 0.05, 20).rotateX(Math.PI / 2), 0, y, -0.03), iron, STILL);
  line.add(at(new THREE.CylinderGeometry(DIAL.r, DIAL.r, 0.05, 20).rotateX(Math.PI / 2), 0, y, -0.045), 0xe8d3a6, STILL);
  // the marks run from the bottom of the shaft round to the top; the two ends are the ones to read
  for (let i = 0; i <= 6; i++) {
    const a = needle(i / 6), end = i === 0 || i === 6, r = DIAL.r * 0.8;
    // seen from the mouth, which looks along +z, right is -x
    line.add(at(new THREE.BoxGeometry(end ? 0.07 : 0.03, end ? 0.15 : 0.1, 0.02).rotateZ(a), -Math.sin(a) * r, y + Math.cos(a) * r, -0.08), end ? 0x8c2a18 : iron, STILL);
  }
  line.add(at(new THREE.BoxGeometry(0.045, DIAL.r * 0.95, 0.025).translate(0, DIAL.r * 0.33, 0), 0, y, -0.1), 0x1a1210, NEEDLE);
  line.add(at(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8).rotateX(Math.PI / 2), 0, y, -0.11), 0xb98a3c, STILL);
  line.add(at(new THREE.ConeGeometry(0.2, 0.13, 6), 0, 2.68, -0.02), 0x4a3526, STILL);
  line.add(at(new THREE.CylinderGeometry(0.1, 0.125, 0.24, 6), 0, 2.49, -0.02), 0xffb060, SIGNAL);
  return `vec2(${(X + DIAL.x).toFixed(3)}, ${(f + y).toFixed(3)})`;
}

/** The haulage cable over the rails with its lamps, and the roots round the landing. */
function drawLine(landing: boolean) {
  const line = new Line();
  const hub = landing ? drawDial(line) : "vec2(0.0)";
  const pts: THREE.Vector3[] = [];
  const over = (z: number) => {
    const x = z > LANDING.z - 4 ? THREE.MathUtils.lerp(mineCenter(LANDING.z - 4) - 1, LANDING.x, (z - LANDING.z + 4) / 4) : mineCenter(z) - 1;
    return new THREE.Vector3(X + x, mineFloor(x, z) + 3.2, z);
  };
  const n = 12, step = (LANDING.z - 1.4 - SHAFT.from) / n;
  for (let i = 0; i <= n; i++) {
    const z = SHAFT.from + i * step, p = over(z);
    pts.push(p);
    if (i < n) pts.push(over(z + step / 2).add(new THREE.Vector3(0, -0.14, 0)));
    // a miner's lamp: hood, glass, foot
    const at = Math.max(0.02, along(z)), y = p.y - 0.42;
    line.add(box(0.03, 0.3, 0.03, p.x, y + 0.27, z), 0x1c1512, 0);
    line.add(new THREE.ConeGeometry(0.19, 0.13, 6).translate(p.x, y + 0.17, z), 0x4a3526, 0);
    line.add(new THREE.CylinderGeometry(0.095, 0.12, 0.22, 6).translate(p.x, y, z), 0xffb060, at);
    line.add(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 6).translate(p.x, y - 0.13, z), 0x4a3526, 0);
  }
  line.add(tube(pts, 0.036, 4, pts.length * 2), 0x2a201b, CABLE);
  if (landing) {
    // roots, like those of the shrine's door, over the cage from one side to the other, with a bead of sap in the front
    const f = mineFloor(LANDING.x, LANDING.z), v = (x: number, y: number, z: number) => new THREE.Vector3(X + LANDING.x + x, f + y, LANDING.z + z);
    const roots: [THREE.Vector3[], number][] = [
      [[v(-1.7, -0.1, -1.1), v(-1.05, 0.9, -0.95), v(0, 1.75, -0.98), v(1, 2.4, -0.85), v(0.9, 2.95, 0.3), v(0.2, 2.6, 1.05), v(-0.6, -0.1, 1.5)], 0.13],
      [[v(1.6, -0.1, -1.2), v(1, 0.7, -0.98), v(0.1, 1.35, -1.0), v(-0.95, 2.1, -0.9), v(-1.05, 2.6, 0.2), v(-0.9, 1.2, 1.0), v(-1.5, -0.1, 1.3)], 0.15],
      [[v(-1.3, -0.1, 0.9), v(-1.05, 1.1, 0.2), v(-0.98, 1.5, -0.8), v(0.2, 0.75, -1.02), v(1.05, 0.5, -0.5), v(1.6, -0.1, 0.4)], 0.1],
      [[v(1.7, -0.1, 0.9), v(1.08, 1.3, 0.5), v(1.02, 2, -0.5), v(0.7, 2.9, 0), v(-0.3, 2.95, 0.4), v(-1.5, -0.1, 0.2)], 0.11],
    ];
    for (const [p, r] of roots) line.add(tube(p, r, 6, 18), 0x5b4433, ROOT);
    line.add(new THREE.IcosahedronGeometry(0.2, 1).scale(1, 1.25, 0.6).translate(X + LANDING.x + 0.05, f + 1.5, LANDING.z - 1.1), 0xffa640, SAP);
  }
  const u = { uLit: { value: 0 }, uRed: { value: 0 }, uSeal: { value: 1 }, uSway: { value: 0 }, uT: { value: 0 }, uTurn: { value: needle(0) }, uSwing: { value: 0 }, uBack: { value: 0 }, uGold: { value: 0 }, uWave: { value: 1 }, uPress: { value: 0 }, uCall: { value: 0 } };
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aAt;\nuniform float uLit, uRed, uSeal, uSway, uT, uTurn, uSwing, uBack, uGold, uWave, uPress, uCall;")
      .replace("#include <color_vertex>", `#include <color_vertex>
        if (aAt > 0.0) {
          float on = smoothstep(aAt - 0.04, aAt, uLit) * step(0.001, uLit);
          float gut = 0.8 + 0.08 * sin(uT * 7.0 + aAt * 40.0) + 0.45 * pow(max(0.0, sin(aAt * 19.0 - uT * 2.6)), 6.0); // and a glimmer that runs the way to go
          // gold from the landing to the mouth, brightest at its head
          float aur = uGold * smoothstep(uWave - 0.02, uWave + 0.02, aAt), head = uGold * exp(-pow((aAt - uWave) * 9.0, 2.0));
          vec3 lamp = mix(mix(vec3(1.05, 0.42, 0.09) * gut, vec3(1.15, 0.045, 0.02), uRed), vec3(1.25, 0.6, 0.06), aur) + vec3(0.5, 0.36, 0.1) * head;
          vColor.rgb = mix(vec3(0.055, 0.042, 0.036), lamp, max(on, max(aur, head)));
        } else if (aAt < -10.5) {
          // the cable: black, until the gold runs up it, and then it glimmers all the way to the mouth
          float s = (position.z - ${SHAFT.from.toFixed(1)}) / ${(LANDING.z - SHAFT.from).toFixed(1)};
          float aur = uGold * smoothstep(uWave - 0.02, uWave + 0.02, s);
          vColor.rgb = mix(vColor.rgb, vec3(1.0, 0.46, 0.05) * (0.7 + 0.5 * pow(0.5 + 0.5 * sin(s * 60.0 + uT * 5.0), 3.0)), aur) + vec3(0.8, 0.55, 0.15) * uGold * exp(-pow((s - uWave) * 9.0, 2.0));
        } else if (aAt < -9.5) {
          // the treadle's lamp: lit while standing on it would do something
          vColor.rgb = mix(vec3(0.055, 0.042, 0.036), vec3(1.2, 0.72, 0.2) * (0.75 + 0.35 * sin(uT * 4.0)), uCall);
        } else if (aAt < -6.5) {
        } else if (aAt < -5.5) {
          // the line to step back over: worn paint, until it is the way out
          vColor.rgb = mix(mix(vColor.rgb, vec3(0.95, 0.47, 0.06), uGold), vec3(0.015, 0.36, 0.2), uBack);
        } else if (aAt < -4.5) {
          vColor.rgb *= 1.0 + uGold * vec3(1.6, 1.25, 0.3); // the bells take the gold too
        } else if (aAt < -3.5) {
          // the signal lamp by the dial: lit once the roots have let go, red while the bells ring
          vColor.rgb = mix(vec3(0.055, 0.042, 0.036), mix(vec3(1.05, 0.42, 0.09), vec3(1.15, 0.045, 0.02), uRed), 1.0 - uSeal) + vec3(0.3, 0.55, 0.3) * uGold * step(uWave, 0.0);
        } else if (aAt < -1.5 && aAt > -2.5) vColor.rgb *= 1.0 + 0.45 * sin(uT * 1.6);`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        if (aAt < -10.5) transformed.x += uSway * 0.05 * sin(uT * 31.0 + position.z * 2.3);
        else if (aAt < -9.5) {
        } else if (aAt < -8.5) transformed.y -= uPress * 0.07;
        else if (aAt < -7.5) {
        } else if (aAt < -6.5) transformed.y -= uSeal * 1.3; // the stubs are what the roots leave
        else if (aAt < -5.5) {
        } else if (aAt < -4.5) {
          vec2 h = vec2(${landing ? `position.x < ${(X + LANDING.x).toFixed(2)} ? ${bellX(0)} : ${bellX(1)}, ${(mineFloor(POSTS[0].x, POSTS[0].z) + BELL.up).toFixed(3)}` : "0.0"});
          vec2 q = transformed.xy - h;
          float c = cos(uSwing), s = sin(uSwing);
          transformed.xy = h + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
        } else if (aAt < -3.5) {
        } else if (aAt < -2.5) {
          vec2 q = transformed.xy - ${hub};
          float c = cos(uTurn), s = sin(uTurn);
          transformed.xy = ${hub} + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
        } else if (aAt < 0.0) transformed.y -= (1.0 - uSeal) * 3.6; // the roots draw back into the ground
        else if (position.z > 11.5) transformed.x += uSway * 0.05 * sin(uT * 31.0 + position.z * 2.3);`);
  };
  mat.customProgramCacheKey = () => "shift-line|" + hub;
  const mesh = tag(new THREE.Mesh(line.geometry(), mat), "prop");
  mesh.name = "shift-line";
  /** The dressing goes into the same mesh once its kits are here, so it costs no draw of its own: the trail's signs, and what stands at the landing. */
  const dress = (kit: (n: string) => THREE.BufferGeometry) => {
    const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion();
    const put = (n: string, x: number, z: number, at: number, o: { yaw?: number; up?: number; flat?: boolean; size?: number; lift?: number; lean?: number } = {}) => {
      q.setFromEuler(e.set(o.flat ? TIP : 0, o.yaw ?? 0, o.lean ?? 0, "XYZ"));
      line.piece(kit(n), m.compose(new THREE.Vector3(X + x, mineFloor(x, z) + (o.up ?? 0), z), q, new THREE.Vector3().setScalar(o.size ?? 1)), at, o.lift);
    };
    for (const p of SIGNS) {
      put("sign", p.x, p.z, STEADY, { yaw: Math.PI, size: 1.35, lift: 1.1 });
      put("sign_lamp", p.x, p.z, Math.max(0.02, along(p.z)), { yaw: Math.PI, size: 1.35 });
    }
    if (landing) {
      put("treadle", TREADLE.x, TREADLE.z, STEADY, { flat: true });
      put("plate", TREADLE.x, TREADLE.z, PLATE, { flat: true });
      put("rim", TREADLE.x, TREADLE.z, CALL, { flat: true });
      put("glass", TREADLE.x + TREADLE.post, TREADLE.z, CALL, { up: 0.52 });
      POSTS.forEach((p) => {
        put("bell_post", p.x, p.z, STEADY, { yaw: p.turn, lean: 0.03 });
        put("bell", p.x + Math.cos(p.turn) * BELL.out, p.z, BELLS, { up: mineFloor(p.x, p.z) - mineFloor(p.x + Math.cos(p.turn) * BELL.out, p.z) + BELL.up });
      });
      for (const c of CRANKS) put("crank_post", c.x, c.z, STEADY, { yaw: facing(c) });
      put("scar", LANDING.x, LANDING.z, STEADY, { flat: true, up: 0.03 });
      for (const d of EDGE) put("dash", d.x, d.z, STEADY, { yaw: d.yaw, flat: true, up: 0.03, lift: 0.62 });
      for (const d of LINE) put("dash", d.x, d.z, BACK, { yaw: d.yaw, flat: true, up: 0.03, size: 1.25, lift: 0.62 });
      for (const d of MARKS) {
        put("marker", d.x, d.z, STEADY);
        put("glass", d.x, d.z, BACK);
      }
      // where each of the roots went into the ground
      for (const [x, z, yaw, size] of [[-1.7, -1.1, 2.6, 1.15], [1.6, -1.2, 0.5, 1.2], [-1.3, 0.95, 3.7, 0.9], [1.6, 0.4, 0, 0.8], [1.7, 1.0, 5.6, 1], [-1.5, 1.35, 4, 1.1]] as const)
        put("stump", LANDING.x + x, LANDING.z + z, STUB, { yaw, size });
    }
    mesh.geometry.dispose();
    mesh.geometry = line.geometry();
  };
  return { mesh, u, dress };
}
/** Where a post's bell hangs, as the shader wants it. */
function bellX(i: 0 | 1) {
  return (X + POSTS[i].x + Math.cos(POSTS[i].turn) * BELL.out).toFixed(3);
}

/** A crank is turned to the landing. */
function facing(c: { x: number; z: number }) {
  return Math.atan2(LANDING.x - c.x, LANDING.z - c.z);
}

type ZonePlayer = ReturnType<ZoneEnv["players"]>[number];
const { bounds: B } = ZONES.mine;
const inMine = (p: { x: number; z: number }) => p.x - X > B.minX - 5 && p.x - X < B.maxX + 5 && p.z > B.minZ - 10 && p.z < B.maxZ + 5;

export function addShiftApproach(b: ZoneBuild, env: ZoneEnv, fight = !!BOSSES.shift_below): ZoneBuild {
  const run = new ShaftRun();
  const { mesh: line, u, dress } = drawLine(!fight);
  b.root.add(line);
  const x = X + LANDING.x, z = LANDING.z, floor = b.groundAt(x, z);
  const top = Math.min(floor + 8, b.ceiling?.(x, z) ?? floor + 7);
  const drumY = top - 0.55, high = Math.max(2.5, drumY - floor - CAGE_H - 0.9);
  const hoist = new THREE.Group();
  hoist.position.set(x, floor, z);
  let cage: THREE.Mesh | null = null, chain: THREE.Mesh | null = null, drum: THREE.Mesh | null = null;
  let wheels: THREE.InstancedMesh | null = null;
  /** the axle it jams on: hot as it lands, and cooling as the time to strike it runs out */
  const hot = new THREE.MeshLambertMaterial({ vertexColors: true });
  let axle: THREE.Mesh | null = null, sparks: THREE.InstancedMesh | null = null;
  const blows = new Blows();
  /** since your last true blow, and from which side; since you were told it was shut */
  let rang = Infinity, side = 1, dull = Infinity, shut = false;
  /** since it came down on you; since you rolled through that; and whether you still have it to do properly */
  let hit = Infinity, rolled = Infinity, again = false;
  /** how far your blows have shoved it over; and how the axle has spun */
  let lean = 0, spin = 0;
  const time = { value: 0 };
  const ring = fight ? null : new Decal(time);
  /** round the nearer crank, while standing at it would do something */
  const stand = fight ? null : new Decal(time);
  for (const p of SIGNS) env.col.circle(X + p.x, p.z, 0.12);
  const geo = (from: THREE.Object3D, n: string) => {
    const o = from.getObjectByName(n) as THREE.Mesh | undefined;
    if (!o?.geometry) throw new Error(`shift approach: missing piece ${n}`);
    return o.geometry;
  };
  if (fight) void loadModel(SIGN).then((s) => dress((n) => geo(s.scene, n)), (err) => console.warn("shift approach: the signs failed to load", err));
  /** You, in the cage: down from the mouth or up from the landing (systems/shift-lift.ts says who may). */
  let ride: { up: boolean; t: number } | null = null;
  const ground = b.groundAt;
  // the cage's floor is under its rider
  b.groundAt = (px, pz) => (ride && Math.hypot(px - x, pz - z) < 0.6 ? floor + run.lift * high : ground(px, pz));
  const stepOut = (me: ZonePlayer, to: { x: number; z: number }) => {
    ride = null;
    me.x = X + to.x;
    me.z = to.z;
    me.y = ground(me.x, me.z);
  };
  const board = (up: boolean) => {
    ride = { up, t: 0 };
    env.audio.clack();
    env.say(up ? "You pull the bar." : "You ring, and step in. Down it goes.");
  };
  const canRide = (at: "up" | "down") => !ride && LIFT.rides && run.st === at;
  if (!fight) {
    b.root.add(hoist, ring!.mesh, stand!.mesh);
    env.col.circle(x, z, 1.1, () => run.landed && !ride);
    for (const p of POSTS) env.col.circle(X + p.x, p.z, 0.2);
    for (const p of CRANKS) env.col.circle(X + p.x, p.z, 0.3);
    for (const p of MARKS) env.col.circle(X + p.x, p.z, 0.1);
    env.col.circle(X + TREADLE.x + TREADLE.post, TREADLE.z, 0.12);
    for (const s of [-1, 0, 1]) env.col.circle(X + DIAL.x + s * 0.5, DIAL.z, 0.22);
    void Promise.all([loadModel(MODEL), loadModel(DRESSING), loadModel(SIGN), loadModel(AXLE)]).then(([{ scene }, kit, sign, shaft]) => {
      dress((n) => geo(n.startsWith("sign") ? sign.scene : n.startsWith("crank") ? scene : kit.scene, n));
      // the scores and the sprung strap are part of the cage: one mesh, and they ride with it
      const worn = mergeGeometries([geo(scene, "cage_b"), geo(kit.scene, "wear")]);
      if (!worn) throw new Error("shift approach: the cage and its wear do not fit together");
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x120c08 });
      const piece = (n: string, g = geo(scene, n)) => {
        const m = tag(new THREE.Mesh(g, mat), "prop");
        m.name = "shift-approach-" + n;
        hoist.add(m);
        return m;
      };
      cage = piece("cage_b", worn);
      cage.castShadow = cage.receiveShadow = true;
      axle = tag(new THREE.Mesh(geo(shaft.scene, "axle"), hot), "prop");
      axle.name = "shift-approach-axle";
      axle.position.y = SHAFT.axle.up;
      cage.add(axle);
      sparks = tag(new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.055, 0.34), new THREE.MeshBasicMaterial({ color: 0xffc860 }), 14), "fx");
      sparks.name = "shift-approach-sparks";
      sparks.visible = sparks.frustumCulled = false;
      hoist.add(sparks);
      chain = piece("chain");
      drum = piece("drum");
      drum.position.y = drumY - floor;
      wheels = tag(new THREE.InstancedMesh(geo(scene, "crank_wheel"), mat, CRANKS.length), "prop");
      wheels.name = "shift-approach-wheels";
      b.root.add(wheels);
      pose();
    }, (err) => console.warn("shift approach: the cage failed to load", err));
  }

  /** seconds since it landed; none yet on this visit */
  let settle = Infinity;
  const spoke = new THREE.Object3D(), turn = new THREE.Matrix4();
  const pose = () => {
    if (!cage || !chain || !drum) return;
    const loose = run.st === "loose";
    const kick = !loose && rang < 0.3 ? Math.sin((rang / 0.3) * Math.PI) * 0.09 * Math.min(1, Math.abs(lean) * 20) : 0; // off the floor, under your blow
    const y = run.lift * high + kick, shake = run.st === "tell" || loose ? Math.sin(time.value * 37) * (loose ? 0.07 : 0.03) : 0;
    cage.position.set(shake, y, 0);
    const rock = rang < 0.5 ? Math.sin(rang * 40) * 0.05 * (1 - rang * 2) : loose ? Math.sin(time.value * 19) * 0.09 : 0; // under your blow, or on its way off
    if (axle) {
      const a = loose ? 0.35 : run.axle, beat = 0.85 + 0.15 * Math.sin(time.value * 14);
      hot.emissive.setRGB(1.1 * Math.min(1, a * 2.5) * beat, (0.1 + 0.4 * a) * Math.min(1, a * 2.5) * beat, 0.03 * a * beat);
      axle.rotation.z = run.lift * high * 2.2 + spin;
    }
    if (sparks && (sparks.visible = rang < 0.45)) {
      for (let i = 0; i < sparks.count; i++) {
        const a = i * 2.4, v = 2.2 + (i % 5) * 0.55, up = Math.sin(a) * v + 1.2;
        spoke.position.set(Math.cos(a) * v * rang, SHAFT.axle.up + up * rang - 5 * rang * rang, side * (SHAFT.axle.end + 0.12 + (0.5 + (i % 3) * 0.5) * rang));
        spoke.rotation.set(-Math.atan2(up - 10 * rang, v), a, 0);
        spoke.scale.setScalar(Math.max(0.01, 1 - rang / 0.45));
        spoke.updateMatrix();
        sparks.setMatrixAt(i, spoke.matrix);
      }
      spoke.scale.setScalar(1);
      sparks.instanceMatrix.needsUpdate = true;
    }
    // its burst side is turned to the way in; once down it settles onto the slope
    cage.rotation.set(run.st === "down" ? TIP * Math.min(1, run.lift === 0 ? settle * 6 : 0) : loose ? TIP : 0, Math.PI + (run.st === "sealed" ? 0.12 : Math.sin(time.value * 0.7) * 0.06 * run.lift), rock + lean);
    // the chain hangs from the drum: 8 m of links, drawn up to fit
    chain.position.set(shake, drumY - floor, 0);
    chain.scale.y = Math.max(0.05, (drumY - floor - y - CAGE_H + 0.1) / 8);
    drum.rotation.x = -y * 2.2;
    // a wheel runs back as the pin wears out: the time that is left can be read off it
    CRANKS.forEach((c, i) => {
      const o = spoke;
      o.position.set(X + c.x, mineFloor(c.x, c.z), c.z);
      o.rotation.set(0, facing(c), 0);
      o.updateMatrix();
      wheels!.setMatrixAt(i, o.matrix.multiply(turn.makeRotationZ(7 * Math.max(run.turned[i], run.pinned / SHAFT.crank.pin)).setPosition(0, 1.05, 0.2)));
    });
    wheels!.instanceMatrix.needsUpdate = true;
  };

  /** how far through the peal it is */
  let peal: number = PEAL.length;
  /** until you are told of a lift you came too late for */
  let late = 0;
  /** since somebody crossed; and the ratchet's last tooth */
  let over = Infinity, tooth = 0;
  let last = -9, cued = -99, click = 0, looked = false, struck = 9;
  const update = (dt: number, t: number) => {
    // it only runs while you are down here: a gap is a visit that ended
    if (t - last > 1 || t < last) {
      run.leave();
      blows.leave();
      ride = null;
      late = lean = 0;
      hit = rolled = Infinity;
      again = false;
    }
    last = t;
    time.value = u.uT.value = t;
    // a friend's zone is known a moment before their place is: until then they stand somewhere far outside the mine
    const all = env.players().filter((p) => !p.dead && p.zone === "mine" && inMine(p));
    const me = env.players()[0], here = !!me && !me.dead && me.zone === "mine";
    if (ride) {
      ride.t += dt;
      if (!here) ride = null;
      else if (ride.up && run.st === "rise" && run.lift > 0.9) {
        stepOut(me, MOUTH_STEP);
        env.audio.bell(0.2, 330);
        env.say("Up, and out by the dial.");
        LIFT.reach("ridden");
      } else if (!ride.up && run.st === "down") {
        stepOut(me, DEEP_STEP);
        LIFT.reach("ridden");
      } else if (run.st === "sealed" || ride.t > 8) stepOut(me, DEEP_STEP);
      else {
        me.x = x;
        me.z = z;
      }
    }
    const mine = here ? { x: me.x - X, z: me.z } : null;
    const close = mine ? Math.hypot(mine.x - LANDING.x, mine.z - LANDING.z) : 99;
    // your own ride down starts at the top; a friend's shows by how high they stand
    const spots = all.map((p) => ({ x: p.x - X, z: p.z, up: p === me ? (ride && !ride.up ? 1 : 0) : Math.max(0, (p.y - floor) / high), id: p === me ? "me" : (p.cid ?? "friend") }));
    // with the fight in place nobody comes near this cage, because there is none
    const events = run.step(dt, env.flag("bram"), fight ? spots.filter((p) => Math.hypot(p.x - LANDING.x, p.z - LANDING.z) > SHAFT.leave) : spots,
      fight ? [] : all.filter((p) => p !== me).map((p) => ({ x: p.x - X, z: p.z, note: (p as { zs?: unknown }).zs })));
    settle += dt;
    struck += dt;
    over += dt;
    hit += dt;
    rolled += dt;
    /** It has come down: were you struck? Rolling under it is no blow, and at the last of your health it only knocks you. */
    const crushed = () => {
      if (!mine || !under(mine)) return false;
      const was = me.hp, dmg = blow(was);
      if (dmg) env.hurt(dmg, x, z);
      if (dmg && me.hp >= was) {
        if (me.action === "dodge") rolled = 0;
        return false;
      }
      hit = 0;
      return true;
    };
    for (const e of events) {
      if (e === "bell") struck = 0;
      if (e === "land") settle = 0;
      if (e === "wake" && mine && mine.z > SHAFT.from - SHAFT.ahead - 1) {
        env.audio.clack();
        if (t - cued > 25 && !events.includes("met")) env.say("The cable is running. There is nobody at the crank.");
        cued = t;
      } else if (e === "clean" && mine) {
        // for everybody down here: it runs past whoever is on the line, or at the dial
        peal = 0;
        const news = LIFT.reach("lifted") ? " Mara, at Hearthfen's forge, should hear of it." : close < 16 ? " The whole line answers." : "";
        env.say((close < 16 ? "A clean lift, and nobody under it." : "Gold runs up the line. A clean lift, down at the landing.") + news);
      } else if (e === "met") {
        late = 1.4; // when you have got your bearings
      } else if (e === "bell" && close > 16) {
        // heard up the shaft by whoever is reading the dial
        if (mine && Math.hypot(mine.x - DIAL.x, mine.z - DIAL.z) < 9) env.audio.bell(0.05, 330);
      } else if (close > 16) continue;
      else if (e === "bell") {
        env.audio.bell(0.22, 330);
        if (run.t < SHAFT.stroke) env.say(again ? "Three bells. Stand clear, and strike the axle as it lands." : run.begun ? "Three bells. Stand clear, or stand to a crank and pin it." : "Three bells. Stand clear of the red.");
      } else if (e === "slack") {
        env.audio.clack();
        env.say("The bells stop. It waits while you stand behind the line.");
      } else if (e === "land") {
        env.audio.thud();
        env.shake(close < 8 ? 0.4 : 0.15);
        if (crushed()) env.say("Caught by the cage. Wait outside the red until it lands." + (run.rests ? " Wind it up at the treadle to try again." : ""));
        else if (run.known && blows.n < SHAFT.axle.need) env.say("Down, and jammed. Strike its axle while it glows.");
        else env.say(run.window ? "Down, and empty. Cross while the ring is green." : "Down, and nobody in it. Over the treadle, a lamp has lit.");
      } else if (e === "cross") {
        over = 0;
        env.audio.bell(0.2, 494);
        env.say((run.crosser === "me" ? "Across, between the bells. " : "Your friend is across, between the bells. ")
          + (run.st === "down" ? "It rests now. Over the treadle, a lamp has lit." : "It will come down once more, and rest."));
      } else if (e === "pin") {
        env.audio.clack();
        env.audio.bell(0.16, 392);
        env.say("Pinned. It hangs there while the ring is green.");
      } else if (e === "slam") {
        env.audio.thud();
        env.shake(close < 8 ? 0.45 : 0.15);
        settle = blows.n = 0;
        again = !events.includes("freed");
        const struck = crushed();
        if (again) env.say(rolled === 0 ? "Rolled through it! On the next fall, strike and get clear."
          : (struck ? "Caught." : "It missed you.") + " It will fall again: strike, then get out of the red.");
      } else if (e === "freed") {
        peal = 0;
        env.say("Clear of it! Gold runs up the line. The treadle is lit.");
      } else if (e === "set") env.audio.thud();
      else if (e === "haul" && ride) env.audio.clack();
      else if (e === "wind" && !events.includes("haul")) env.say("The drum takes your weight. Up it goes.");
      else if (e === "haul" && settle < 1e6) {
        if (run.window) { // of itself, and it will be back: the ring says how soon
          env.audio.clack();
          if (again) env.say("Up it goes, to fall again. Wait outside the ring.");
        }
        else env.say(events.includes("wind") ? "The drum takes your weight. Up it goes." : "Up it goes again.");
      }
      else if (e === "ready") {
        // one low stroke: it hangs at the top, and will come again
        env.audio.bell(0.12, 196);
        struck = 0;
      }
    }
    rang += dt;
    dull += dt;
    const blow1 = blows.step(dt, mine && !ride ? { ...mine, yaw: me.yaw, action: me.action } : null, run.axle, run.st === "down");
    if (blow1 === "true") {
      rang = 0;
      side = mine!.z < LANDING.z ? -1 : 1;
      const left = SHAFT.axle.need - blows.n;
      env.audio.hit(true);
      env.audio.bell(0.2, [784, 659, 523][Math.max(0, left)] ?? 784);
      env.shake(0.12);
      if (left > 0) env.say(left === 2 ? "Struck true. Twice more, while it glows." : "Struck true. Once more.");
      else if (left === 0 && spots.length === 1 && run.loosen()) {
        struck = 0;
        env.audio.clack();
        env.shake(0.3);
        env.say("It breaks loose! Out of the red!");
      } else if (left === 0) {
        over = 0;
        env.say("The axle rings right through. You have the measure of it.");
      }
    } else if (blow1 === "shut") {
      env.audio.clack();
      if (dull > 6) env.say(run.rests ? "Cold iron. Wind it up at the treadle, and it falls again." : "Cold iron. Strike as it lands, while the axle glows.");
      dull = 0;
    }
    if (run.st === "loose") spin += dt * 16;
    // it stays where your blows have shoved it, until it moves again
    const goal = run.st === "down" && spots.length === 1 && blows.n < SHAFT.axle.need ? side * 0.075 * blows.n : 0; // to your right, from either end
    lean += (goal - lean) * Math.min(1, dt * (goal ? 14 : 5));
    // it has gone cold with you still in its way
    const open = run.axle > 0;
    if (shut && !open && run.st === "down" && run.window && mine && under(mine)) env.say("It cools. Back out before the bells.");
    else if (shut && !open && again && run.rests && close < 16) env.say("It rests. Wind it up at the treadle to try again.");
    shut = open;
    if (late > 0 && (late -= dt) <= 0 && u.uGold.value) {
      peal = 2; // the end of the peal, still in the air
      env.say("Gold, all down the line. Somebody made a clean lift before you came.");
    }
    // the bells climb with the gold
    if (peal < PEAL.length && run.gold >= peal * 0.42) env.audio.bell(close < 16 ? 0.2 : 0.09, PEAL[peal++]);
    if ((run.st === "rise" || run.st === "lower") && close < 16 && (click -= dt) <= 0) {
      env.audio.clack();
      click = 0.42;
    }
    // the drum takes up its slack before it hauls: three teeth, a second apart
    const left = run.pinned || (run.st === "down" && run.window ? SHAFT.rest - run.t : 0), teeth = left ? Math.ceil(left) : 0;
    if (teeth && teeth < 4 && teeth !== tooth && close < 16) env.audio.clack();
    tooth = teeth;
    if (run.st === "up") looked = false;
    const stroke = run.st === "tell" ? Math.max(0, 1 - (run.t % SHAFT.stroke) / SHAFT.stroke) : 0;
    u.uLit.value = run.lit;
    u.uRed.value = run.st === "tell" ? 0.45 + 0.55 * stroke : run.st === "fall" || run.st === "loose" ? 1 : 0;
    u.uGold.value = run.gold < 1e6 ? 1 : 0;
    u.uWave.value = run.wave;
    u.uPress.value = run.press;
    u.uCall.value = run.wants ? 1 : 0;
    u.uSeal.value = run.seal;
    u.uSway.value = run.st === "tell" || run.st === "loose" || run.st === "rise" ? 1 : run.lit * 0.25;
    if (ring) {
      if (run.warn > 0) ring.show(0, x, floor, z, 0, SHAFT.r, run.warn, { color: DANGER });
      else if (hit < 1.2) ring.show(0, x, floor, z, 0, SHAFT.r, 1, { color: DANGER, alpha: Math.min(1, (1.2 - hit) * 2) }); // where you stood, and why
      else if (rolled < 1.2) ring.show(0, x, floor, z, 0, SHAFT.r, 1, { color: SAFE, alpha: Math.min(1, (1.2 - rolled) * 2) }); // it came down on you, and did nothing
      else if (settle < 0.55 && run.gold > 1.1) ring.show(0, x, floor, z, 0, SHAFT.r * (0.7 + settle * 1.6), 0, { color: DUST, alpha: 1 - settle / 0.55 }); // the dust it throws out
      else if (over < 1.1) ring.show(0, x, floor, z, 0, SHAFT.r * (0.4 + over * 2.2), 0, { color: GOLD, alpha: 1 - over / 1.1 });
      else if (run.window > 0) ring.show(0, x, floor, z, 0, SHAFT.r, run.window, { color: SAFE });
      else if (run.gold < 1.1) ring.show(0, x, floor, z, 0, SHAFT.r * (0.4 + run.gold * 2.2), 0, { color: GOLD, alpha: 1 - run.gold / 1.1 });
      else ring.hide();
      const at = mine && run.cranky && close < 14 ? CRANKS.reduce((a, c) => (Math.hypot(c.x - mine.x, c.z - mine.z) < Math.hypot(a.x - mine.x, a.z - mine.z) ? c : a)) : null;
      if (at) stand!.show(0, X + at.x, mineFloor(at.x, at.z), at.z, 0, SHAFT.crank.r, run.turned[CRANKS.indexOf(at)], { color: SAFE });
      else stand!.hide();
      stand!.mesh.rotation.x = ring.mesh.rotation.x = TIP; // the floor falls away: level, its near half would be under it
    }
    // an old needle: it trembles while the drum is turning
    u.uTurn.value = needle(run.lift) + (run.st === "rise" || run.st === "tell" ? Math.sin(t * 23) * 0.025 : 0);
    u.uSwing.value = struck < 4 ? Math.sin(struck * 9) * 0.5 * Math.exp(-struck * 1.3) : 0;
    u.uBack.value = run.back * (run.st === "down" ? 0.85 + 0.15 * Math.sin(t * 2.4) : 1);
    pose();
  };

  if (!fight) {
    b.interacts = [...(b.interacts ?? []), {
      x: X + DIAL.x, z: DIAL.z, r: 2.2,
      label: () => (ride ? null : canRide("up") ? "Ride the lift down" : "Read the lift's dial"),
      act: () => canRide("up") ? board(false) : env.say(
        run.st === "sealed" ? "The lift stands at the bottom. The needle is stiff with roots: a warden's work."
          : run.st === "down" ? "The lift is down, at the end of the rails."
            : run.st === "up" ? "The lift is up, past the Cart Hall. Nobody has wound it." : "The needle is moving."),
    }, {
      x, z, r: 2.6,
      label: () => (run.st === "sealed" ? "Look at the seal" : run.st !== "down" || ride || run.axle || hit < 4 || (again && !run.rests) ? null : canRide("down") ? "Ride the lift up" : "Look in the cage"),
      act: () => {
        if (canRide("down")) return board(true);
        if (run.st === "sealed") return env.say("A warden's roots, sealed with sap. Bram's. It will not move while he stands.");
        env.audio.clack();
        env.say(looked ? "Still empty. There is a treadle back by the rails, under a lamp. It would wind it up." : "Empty. The bar is still warm, as if somebody had just stepped out.");
        looked = true;
      },
    }, {
      x: X + TREADLE.x, z: TREADLE.z, r: 1.7,
      label: () => (run.wants && (run.press === 0 || run.stale) ? "Look at the treadle" : null),
      act: () => env.say(run.stale ? "It is trodden down already. Step off it, and on again." : "It wants a body's weight. Stand on it, and the drum will turn."),
    }, ...CRANKS.map((c) => ({
      x: X + c.x, z: c.z, r: 1.6,
      label: () => (run.st === "sealed" || run.cranky || run.pinned ? null : "Look at the crank"),
      act: () => env.say("It stops the drum. Stand to it while the bells ring, and the cage hangs where it is."),
    }))];
  }
  // what a friend who comes in late would have missed goes out with where you stand
  if (!fight) Object.assign(b, { share: () => run.note });
  const before = b.update;
  b.update = (dt, t) => {
    before?.(dt, t);
    update(dt, t);
  };
  return b;
}

/** The mine, with the way down to the Shift Below in it. */
export const buildMineApproach = (env: ZoneEnv): ZoneBuild => addShiftApproach(buildMine(env), env);
