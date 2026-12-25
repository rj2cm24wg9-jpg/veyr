import * as THREE from "three";
import { SEAM_RESPAWN_SECONDS } from "../data/mining.ts";
import { lowTier } from "../engine/lowTier.ts";
import { dressSeam, wornNormals } from "../look/crag.ts";
import { SEAM_MESHES } from "./seam-meshes.ts";
import { forgetWound, noteBreak, noteWound, sinceBreak, woundOf } from "./seam-memory.ts";
import { chunks, lumpTurns, packTurns, woundAt, type Point } from "./seam-wound.ts";
import { changed, HEAP_GROWN, HEAP_LOW, LUMPS, settled, SPENT_PLAYED, struck, temper, type SeamLook } from "./seam-state.ts";

export type SeamShape = keyof typeof SEAM_MESHES;

/** Seconds on the drawing clock; every seam's shader reads it, so a rock costs nothing while nobody strikes it. */
export const clock = { value: 0 };
/** The seam that answers a sounding: where it stands, and from when until when (seam-prospect.ts sets it). */
export const call = { value: new THREE.Vector4(0, 0, 0, -1) };
export const now = () => performance.now() / 1000;
/** Where the player last looked from: a blow comes from that side. */
export const lens = new THREE.Vector3();
/** The way that camera looks. */
export const gaze = new THREE.Vector3(0, 0, -1);

/** The facets a Blender script packed (ore_seam.py, ore_tub.py): each corner with the point its part moves about, and the part's number. */
export function facets(packed: string) {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer), n = view.getUint16(0, true) * 3;
  const position = new Float32Array(n * 3), color = new Float32Array(n * 3), lump = new Float32Array(n * 4);
  let at = 2;
  const metres = () => { at += 2; return view.getInt16(at - 2, true) / 1000; };
  for (let i = 0; i < n; i += 3) {
    const part = bytes[at++], pivot = [metres(), metres(), metres()];
    for (let k = i; k < i + 3; k++) {
      lump.set([...pivot, part], k * 4);
      for (let c = 0; c < 3; c++) position[k * 3 + c] = metres();
      for (let c = 0; c < 3; c++) color[k * 3 + c] = (bytes[at++] / 255) ** 2.2;
    }
  }
  return { n, position, color, lump };
}

function unpack(shape: SeamShape): THREE.BufferGeometry {
  const { n, position, color, lump } = facets(SEAM_MESHES[shape]);
  // the rock has no pivots of its own: its facets are shared out among chunks, and each chunk moves about its middle
  const rock: number[] = [], middles: Point[] = [];
  for (let i = 0; i < n; i += 3) if (!lump[i * 4 + 3]) {
    rock.push(i);
    middles.push([0, 1, 2].map((c) => (position[i * 3 + c] + position[i * 3 + 3 + c] + position[i * 3 + 6 + c]) / 3) as Point);
  }
  for (const [f, chunk] of chunks(middles).entries()) for (let k = rock[f]; k < rock[f] + 3; k++) lump.set(chunk, k * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geo.setAttribute("aLump", new THREE.BufferAttribute(lump, 4)); // the middle of the lump, or of the rock's chunk, and the lump's number (0 is the rock)
  geo.setAttribute("normal", new THREE.BufferAttribute(wornNormals(position, (i) => lump[i * 4 + 3]), 3)); // the facets themselves are found in the shader
  return geo;
}

const VERTEX_HEAD = /* glsl */ `
  attribute vec4 aLump;
  attribute vec4 aLook;  // lumps now, lumps before, when it changed, 1 while spent
  attribute vec3 aWound; // where the pick went in
  attribute vec4 aTurns; // the order the lumps fall in, nearest the wound first (seam-wound.ts packs it), and the slope of the ground
  attribute vec4 aKind;  // ore the break pays, hits gone 0..1, 1 for a gem, how hard the rock is (temper)
  uniform vec4 uCall; // the seam that answers a sounding: x, z, from, until
  uniform float uClock, uTop; // the clock, and how tall the whole rock stands
  varying float vPart, vCrack, vHot, vLive, vOpen, vGlow;
  varying vec3 vRock, vOre, vWound;
  float turnOf(float lump) {
    float k = mod(lump - 1.0, 4.0), shift = k < 0.5 ? 1.0 : k < 1.5 ? 8.0 : k < 2.5 ? 64.0 : 512.0;
    return mod(floor((lump < 4.5 ? aTurns.x : aTurns.y) / shift + 0.0001), 8.0) + 1.0;
  }
  // the hollow: corners near the wound are driven in toward the heart of the rock
  vec3 hollowed(vec3 p, float worn) {
    float near = 1.0 - smoothstep(0.15, 1.2, distance(p, aWound));
    return p - vec3(normalize(aWound.xz + 0.001), 0.0).xzy * near * worn;
  }
  float rise(float t) { t = clamp(t, 0.0, 1.0) - 1.0; return 1.0 + t * t * (2.7 * t + 1.7); } // overshoots, then settles
  vec3 spun(vec3 p, float a, float tilt) {
    float c = cos(a), s = sin(a);
    p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
    c = cos(tilt); s = sin(tilt);
    return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  }`;

const VERTEX_BODY = /* glsl */ `
  float id = aLump.w < 0.5 ? 0.0 : turnOf(aLump.w), age = uClock - aLook.z;
  bool spent = aLook.w > 0.5, struck = !spent && aLook.x < aLook.y, reborn = !spent && aLook.y < 0.5;
  // regrowth goes in ${LUMPS} steps, a sprout to each (heapAt says the same to the tests)
  float turns = max(0.0, (age - ${SPENT_PLAYED.toFixed(1)}) / ${((SEAM_RESPAWN_SECONDS - SPENT_PLAYED) / LUMPS).toFixed(3)});
  float grown = min(1.0, (floor(turns) + smoothstep(0.0, 0.2, fract(turns))) / ${LUMPS.toFixed(1)});
  float heapUp = mix(${HEAP_LOW.toFixed(2)}, ${HEAP_GROWN.toFixed(2)}, grown) / uTop;
  // the return, from the foot up: each slab, and each lump, by its own height
  float climb = (age - 0.45 * aLump.y / uTop) / 0.55;
  float up = reborn ? mix(${HEAP_GROWN.toFixed(2)} / uTop, 1.0, rise(climb)) : 1.0, wide = reborn ? mix(0.8, 1.0, rise(climb)) : 1.0;
  vLive = spent ? mix(1.0, grown, smoothstep(0.2, 1.4, age)) : 1.0; // how far up the rock the life has climbed
  // how deep the wound is: driven in at the blow, closed as the seam returns
  float worn = mix(1.0 - aLook.y / 8.0, 1.0 - aLook.x / 8.0, struck ? smoothstep(0.0, 0.07, age) : smoothstep(0.1, 0.9, age));
  // each ore answers in its own way: soft rock jumps and slumps, hard rock holds, glows at the wound and bursts wide, a gem rings
  float hard = aKind.w;
  vGlow = struck || (spent && age < 3.0) ? hard * (1.0 - aKind.z) * exp(-age * 2.4) : 0.0;
  vWound = aWound; vOpen = spent ? 0.0 : worn;
  vPart = id; vOre = instanceColor; vRock = transformed; vCrack = spent ? mix(1.0, 0.4 * (1.0 - grown), smoothstep(0.2, 1.4, age)) : reborn ? worn : aKind.y;
  vHot = struck ? 0.55 * exp(-age * 7.0) : reborn ? 0.5 * exp(-max(0.0, age - 0.3) * 3.0) : 0.0;
  if (id < 0.5) {
    // the rock moves by its chunks: aLump.xyz is the middle of this one
    float grain = fract(sin(dot(aLump.xyz, vec3(12.9, 78.2, 37.7))) * 437.5), reach = distance(aLump.xyz, aWound);
    vec3 outward = normalize(vec3(aLump.x, 0.35, aLump.z) + 0.001);
    if (spent) {
      // it bursts from the wound outward, and every slab tumbles into the heap
      vec3 whole = hollowed(transformed, 0.7 * (1.0 - aLook.y / 8.0)), heap = transformed;
      heap.y *= heapUp * (0.8 + 0.4 * fract(sin(dot(floor(position.xz * 3.1), vec2(12.9, 78.2))) * 437.5));
      heap.xz *= 0.72 + 0.08 * grown;
      float fall = clamp((age - 0.07 * reach) / (mix(0.26, 0.5, hard) + 0.16 * grain), 0.0, 1.0), flight = sin(fall * 3.1416);
      vec3 middle = mix(aLump.xyz, aLump.xyz * vec3(0.72, heapUp, 0.72), fall * fall);
      transformed = mix(whole, heap, fall * fall);
      transformed = middle + spun(transformed - middle, (grain - 0.5) * 2.4 * flight, (grain - 0.35) * 1.6 * flight) * (1.0 - mix(0.5, 0.1, hard) * flight);
      transformed += outward * flight * (0.35 + 0.55 * grain) * mix(0.25, 1.4, hard);
      // the last sprout is out: it stirs, about to rise
      transformed.xz += 0.012 * sin(uClock * 31.0 + position.y * 9.0) * step(7.0, turns) * step(0.8, fract(uClock * 0.7));
      vHot = 0.5 * exp(-age * 5.0);
    } else {
      transformed = hollowed(transformed, 0.7 * worn);
      if (reborn) {
        // slab by slab from the foot, it climbs back and locks together
        transformed *= vec3(wide, up, wide);
        transformed += outward * 0.3 * sin(3.1416 * clamp(climb, 0.0, 1.0)) * (0.4 + 0.6 * grain);
      } else if (struck) {
        // a blow rocks it back, and the slabs round the wound jump and settle
        float ring = exp(-age * 10.0) * cos(age * 46.0), late = max(0.0, age - 0.05 * reach);
        transformed.y *= 1.0 - 0.05 * ring;
        transformed.xz *= 1.0 + 0.03 * ring;
        transformed += outward * (0.1 + 0.14 * grain) * mix(1.5, 0.45, hard) * (1.0 - smoothstep(0.3, 1.9, reach)) * sin(3.1416 * clamp(late / 0.22, 0.0, 1.0));
      }
    }
  } else {
    vec3 shape = position - aLump.xyz, at = aLump.xyz, out2 = vec3(normalize(aLump.xz + 0.001), 0.0);
    if (aKind.z > 0.5) shape *= vec3(0.72, 1.55, 0.72); // gems stand as crystals
    float size = 0.0;
    vGlow = 0.0; // on ore, the glow is a gem's ringing
    // where a lump knocked off comes to lie: clear of the rock, and not in its neighbour's place
    float drop = 1.5 + 0.5 * fract(id * 0.37), land;
    vec2 clear = out2.xy * 0.72 + vec2(-out2.y, out2.x) * (fract(id * 0.618) - 0.5) * 1.1, rolled = out2.xy * 0.12;
    float floorY = 0.1 + dot(at.xz + clear + rolled, aTurns.zw);
    vec3 lying = vec3(at.xz + clear + rolled, floorY).xzy;
    land = (drop + sqrt(drop * drop + 26.0 * max(0.0, at.y - floorY))) / 13.0;
    if (spent && age < 1.9) {
      // the break gathers up all that was knocked loose. What it pays leaps out, hangs turning over the heap, and is taken
      vec3 start = id > aLook.y + 0.5 ? lying : hollowed(at, 0.7 * (1.0 - aLook.y / 8.0));
      float share = 9.0 - id, lift = 1.0 - pow(1.0 - clamp(age / 0.45, 0.0, 1.0), 3.0), take = smoothstep(1.25, 1.7, age);
      if (share <= aKind.x) {
        float a = 6.283 * share / aKind.x + age * 1.6;
        vec3 hang = vec3(cos(a) * 0.8 * (1.0 - take), 2.15 + 0.08 * sin(age * 5.0 + share) + 0.5 * take, sin(a) * 0.8 * (1.0 - take));
        at = mix(start, hang, lift);
        shape = spun(shape, age * 4.0 + id, 0.35);
        size = mix(0.72, 1.2, rise(age / 0.25)) * (1.0 - take);
        vHot = 0.22 + 0.6 * exp(-age * 5.0);
      } else {
        // the rest is drawn in after it, one behind another
        float g = smoothstep(0.0, 1.0, (age - 0.1 - 0.05 * share) / 0.6);
        at = mix(start, vec3(0.0, 2.15, 0.0), g * g);
        shape = spun(shape, id + age * 5.0, age * 3.0);
        size = 0.72 * (1.0 - smoothstep(0.55, 1.0, g));
        vHot = 0.12 + 0.4 * g;
      }
    } else if (!spent && id > aLook.x + 0.5) {
      // knocked off: thrown clear, one bounce, and there it lies until the rock breaks
      float fell = id < aLook.y + 0.5 ? age : 60.0, t = min(fell, land), hop = min(max(0.0, fell - land), 0.3);
      at.xz += clear * t / land + rolled * hop / 0.3;
      at.y = max(floorY, at.y + drop * t - 6.5 * t * t) + max(0.0, 1.2 * hop - 4.0 * hop * hop);
      shape = spun(shape, (t + hop) * (7.0 + id), (t + hop) * 6.0);
      size = 1.0 - 0.28 * hop / 0.3;
      vHot = 0.06 + 0.64 * exp(-fell * 3.0);
    } else if (spent) {
      // the ore comes back one sprout at a time, so the heap says how long is left
      float turn = turns - (8.0 - id); // the struck side comes back first
      at *= vec3(0.74 + 0.08 * grown, heapUp, 0.74 + 0.08 * grown); // on the face of the heap, and up with it
      // first only a glint winking in the rubble, then it swells into ore
      float swell = smoothstep(0.9, 2.2, turn), wink = pow(0.5 + 0.5 * sin(uClock * 2.6 + id * 2.4), 6.0);
      size = mix(0.2 + 0.12 * wink, 0.55 + 0.25 * clamp(turn / 4.0, 0.0, 1.0), swell) * rise(turn * 6.0) * step(0.0001, turn);
      vHot = mix(0.35 + 1.1 * wink, 0.2, swell) + 0.5 * exp(-max(0.0, turn) * 18.0);
    } else if (id < aLook.x + 0.5) {
      at = hollowed(at, 0.7 * worn);
      at *= vec3(wide, up, wide);
      // the ore rides out with the stone it sits on
      vec3 proud = normalize(vec3(aLump.x, 0.35, aLump.z) + 0.001);
      if (reborn) at += proud * 0.34 * sin(3.1416 * clamp(climb, 0.0, 1.0));
      else if (struck) at += proud * 0.2 * (1.0 - smoothstep(0.3, 1.9, distance(aLump.xyz, aWound))) * sin(3.1416 * clamp(age / 0.22, 0.0, 1.0));
      size = reborn ? mix(0.8, 1.0, rise(climb)) : 1.0;
      // ready to work: a gleam climbs the ore, each rock in its own time
      float gleam = aLump.y / uTop + 0.35 - 2.6 * fract(uClock / 4.6 + instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.211);
      vHot += 0.07 + 0.3 * exp(-gleam * gleam * 22.0);
      // the seam that answers a sounding beats like a struck bell
      if (uClock < uCall.w && uClock > uCall.z && distance(instanceMatrix[3].xz, uCall.xy) < 0.1) vHot += 0.45 * exp(-3.0 * fract((uClock - uCall.z) * 0.9));
      // a gem rings: light runs out from the wound, crystal to crystal, and back
      float wave = distance(aLump.xyz, aWound) - 1.3 * abs(sin(age * 3.6));
      if (struck) vGlow = aKind.z * 0.85 * exp(-wave * wave * 7.0 - age * 1.4);
    }
    // a camera backed into a gallery wall must not be filled by ore: a lump gives way when the lens is on it, or behind it
    mat4 toEye = modelViewMatrix * instanceMatrix;
    vec3 eye = -(toEye * vec4(at, 1.0)).xyz;
    float near = length(eye), front = dot(eye / max(near, 0.001), normalize(mat3(toEye) * vec3(out2.x, 0.0, out2.y)));
    size *= smoothstep(0.45, 0.9, near) * max(smoothstep(2.6, 3.6, near), smoothstep(-0.4, -0.05, front));
    transformed = at + shape * size;
  }`;

const FRAGMENT_COLOR = /* glsl */ `
  float edge = 0.0;
  vec3 heat = vec3(0.0);
  if (vPart > 0.5) {
    diffuseColor.rgb *= vOre;
    heat = mix(vOre, vec3(1.0), 0.45) * vGlow;
  } else {
    // dark rock threaded with the ore, cracking as the blows land
    vec3 p = vRock;
    float u = atan(p.z, p.x);
    float thread = smoothstep(0.86, 0.98, sin(5.0 * p.y + 3.0 * u + 0.7 * sin(u * 7.0))) * smoothstep(-0.2, 0.5, sin(7.0 * p.x + 3.0 * p.z));
    // most rocks in sight are whole, and skip all of this
    float crack = 0.0, raw = 0.0, lip = 0.0;
    vec3 pit = vec3(0.0);
    if (max(vCrack, vOpen) > 0.004) {
      // cracks run out from the wound, further with every blow
      vec3 off = p - vWound;
      float r = length(off), turn = atan(off.y, dot(off.xz, normalize(vec2(-vWound.z, vWound.x) + 0.001)));
      float wander = turn + 0.32 * sin(r * 5.0) + 0.13 * sin(r * 13.0 + turn);
      float reach = 1.0 - smoothstep(0.55, 1.0, r / (0.7 + 2.3 * vCrack));
      crack = step(0.01, vCrack) * reach * (1.0 - smoothstep(0.012, 0.03 + 0.03 * vCrack, abs(sin(wander * 2.5)) * r / 2.5 + 0.02 * (1.0 - reach)));
      // the hollow: a jagged mouth, pick marks cut in hard planes, dark under its upper lip, lit on the lower, ore thick inside
      float around = (turn / 6.2832 + 0.5) * 9.0, sector = floor(around);
      float jag = mix(chip(vec2(sector, 3.0)), chip(vec2(mod(sector + 1.0, 9.0), 3.0)), fract(around));
      float mouth = (0.26 + 0.6 * vOpen) * (0.72 + 0.5 * jag), deep = clamp(1.0 - r / mouth, 0.0, 1.0);
      raw = step(0.01, vOpen) * step(r, mouth);
      vec2 across = vec2(dot(off.xz, normalize(vec2(-vWound.z, vWound.x) + 0.001)), off.y);
      // broken stone: rings of chips about the pick, each ring cut its own way
      float band = floor(r * 6.5 + 0.45 * sin(turn * 3.0 + 1.0) + 0.3 * sin(turn * 7.0));
      vec2 cut = vec2(floor(turn * (1.1 + 0.55 * band) + 6.0 * chip(vec2(band, 5.0))), band);
      pit = vec3(0.4, 0.325, 0.29) * (0.72 + 0.5 * chip(cut));
      pit = mix(pit, vOre * (0.75 + 0.4 * chip(cut + 7.0)), step(0.74 - 0.4 * deep, chip(cut + 3.0)));
      float under = clamp(0.35 + 0.75 * across.y / mouth, 0.0, 1.0); // the light comes from above
      pit = mix(pit, vec3(0.05, 0.036, 0.05), clamp(0.72 * under + 0.35 * smoothstep(0.2, 0.9, deep), 0.0, 0.88));
      lip = step(0.01, vOpen) * (1.0 - smoothstep(0.0, 0.05, r - mouth)) * step(mouth, r) * clamp(0.5 - across.y / mouth, 0.0, 1.0);
      // struck iron and harder: the bitten stone glows, amber at the heart to red at the rim, and cools
      // it stays in the hollow, chip by chip, and runs out along the cracks
      float bite = vGlow * max(raw * (0.25 + 0.75 * deep) * step(0.3, chip(cut + 11.0)) * (0.6 + 0.4 * chip(cut + 13.0)), 0.8 * crack * (1.0 - raw));
      heat = vec3(1.0, 0.2 + 0.3 * bite * bite, 0.03) * bite;
    }
    // spent rock is cold ash; life climbs it from the foot, with a warm ember of the ore along its edge
    float over = p.y / uTop + 0.05 * sin(u * 5.0) + 0.025 * sin(u * 13.0) - vLive * 1.12;
    float live = 1.0 - smoothstep(-0.03, 0.03, over);
    edge = step(0.004, vLive) * step(vLive, 0.996) * exp(-abs(over) * 13.0);
    vec3 stone = mix(vec3(0.115, 0.12, 0.165), mix(vec3(0.25, 0.21, 0.21), vOre, thread * 0.7), live);
    stone = mix(stone * (1.0 + 1.1 * lip), pit, raw);
    diffuseColor.rgb *= mix(stone, vec3(0.021, 0.014, 0.013), crack * (1.0 - raw) * 0.92);
  }`;

/** How the ground falls away along a rock's own two axes, so ore knocked off it lies on a bank and not over it. */
export function slopeAt(rock: THREE.Matrix4, ground: (x: number, z: number) => number): [number, number] {
  const height = (x: number, z: number) => { const p = new THREE.Vector3(x, 0, z).applyMatrix4(rock); return ground(p.x, p.z); };
  const fall = (a: number, b: number) => Math.max(-0.7, Math.min(0.7, (a - b) / 3 || 0));
  return [fall(height(1.5, 0), height(-1.5, 0)), fall(height(0, 1.5), height(0, -1.5))];
}

/** One draw a shape and zone, as before; all the motion is in the shader. */
export function seamMesh(shape: SeamShape, count: number) {
  const geo = unpack(shape);
  const looks = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const kinds = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aLook", looks);
  geo.setAttribute("aKind", kinds);
  const wounds = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const turns = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aWound", wounds);
  geo.setAttribute("aTurns", turns);
  const rock = geo.getAttribute("position"), part = geo.getAttribute("aLump");
  const corners: Point[] = [], lumps: Point[] = [];
  for (let i = 0; i < rock.count; i++) {
    if (part.getW(i)) lumps[part.getW(i) - 1] = [part.getX(i), part.getY(i), part.getZ(i)];
    else corners.push([rock.getX(i), rock.getY(i), rock.getZ(i)]);
  }
  const top = Math.max(...corners.map((c) => c[1]));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  mat.onBeforeCompile = (shader, renderer) => {
    shader.uniforms.uClock = clock;
    shader.uniforms.uCall = call;
    shader.uniforms.uTop = { value: top };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>" + VERTEX_HEAD).replace("#include <begin_vertex>", "#include <begin_vertex>" + VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uTop;\nvarying float vPart, vCrack, vHot, vLive, vOpen, vGlow;\nvarying vec3 vRock, vOre, vWound;\nfloat chip(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }")
      // vertex colour is the baked shade; instance colour is the ore's, and only the ore wears it
      .replace("#include <color_fragment>", "diffuseColor.rgb *= vShade;" + FRAGMENT_COLOR)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += mix(vec3(1.0, 0.62, 0.3), vOre, step(0.5, vPart)) * vHot * (vPart > 0.5 ? 1.0 : 0.22) + mix(vOre, vec3(1.0, 0.55, 0.22), 0.45) * edge * 0.17 + heat;")
      .replace("varying float vPart", "varying vec3 vShade;\nvarying float vPart");
    shader.vertexShader = shader.vertexShader.replace("varying float vPart", "varying vec3 vShade;\n  varying float vPart").replace("vPart = id;", "vShade = color; vPart = id;");
    if (!lowTier()) dressSeam(shader, renderer);
  };
  mat.customProgramCacheKey = () => `seam${lowTier()}`;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.receiveShadow = true;
  mesh.onBeforeRender = (_r, _s, camera) => { clock.value = now(); lens.setFromMatrixPosition(camera.matrixWorld); gaze.setFromMatrixColumn(camera.matrixWorld, 2).negate(); };
  const frame = new THREE.Matrix4(), from = new THREE.Vector3();
  return {
    mesh,
    /** Tells one seam its hits: call as often as you like, it acts only on a change. */
    seam(id: string, i: number, max: number, pays: number, gem: boolean, slope: [number, number] = [0, 0]) {
      let shown = max, look: SeamLook = settled(max, max, now());
      const write = () => {
        looks.setXYZW(i, look.lumps, look.before, look.since, look.stage === "spent" ? 1 : 0);
        kinds.setXYZW(i, pays, 1 - Math.max(0, shown) / max, gem ? 1 : 0, temper(max));
        looks.needsUpdate = kinds.needsUpdate = true;
      };
      const open = (blow: boolean) => {
        mesh.getMatrixAt(i, frame);
        from.copy(lens).applyMatrix4(frame.invert());
        // a wound already noted is kept (a saved seam one hit down looks just like a first blow), while it is still a corner of this rock
        const kept = woundOf(id);
        const wound = (kept && corners.find((c) => c.every((v, k) => Math.abs(v - kept[k]) < 0.005))) ?? woundAt(corners, [from.x, from.y, from.z], shape === "wall");
        if (blow) noteWound(id, wound);
        wounds.setXYZ(i, ...wound);
        turns.setXYZW(i, ...packTurns(lumpTurns(lumps, wound)), ...slope);
        wounds.needsUpdate = turns.needsUpdate = true;
      };
      write();
      open(false);
      return (left: number) => {
        if (left === shown) return;
        // the first blow opens the wound, as does finding a rock already worked; later blows go into the same one
        if (left < shown && (shown === max || !struck(shown, left))) open(struck(shown, left));
        if (left >= max) forgetWound(id);
        if (left <= 0 && struck(shown, left)) noteBreak(id);
        look = changed(look, shown, left, max, now(), left <= 0 ? sinceBreak(id) ?? 0 : 0);
        shown = left;
        write();
      };
    },
  };
}
