import * as THREE from "three";
import type { Mark } from "../systems/combat/body.ts";
import { tag } from "./tag.ts";

/**
 * BODY-02: a heavy blow breaks the ground it lands on. A slam cracks it, a charge tears furrows along the way the body
 * went, a great swing scores it; earth is thrown out, falls back by gravity, hops once and lies there until the scar
 * fades. A picture only: who is struck is still judged by the Mark alone, and nothing here is saved or sent.
 *
 * RAIN-ON-SCARS: in the wet, what is broken turns dark, fills with rainwater that the drops ring, and drains as the
 * ground dries (how wet it is comes from engine/dusk.ts, as the height of the ground does).
 *
 * Everything is one mesh and one draw call, and there is none while no scar is showing. Each scar is a small sheet laid
 * over the terrain when it is made; after that the shader does the moving, so a frame costs no work on the CPU.
 */

/** Scars kept at once; the oldest gives way. */
export const SCARS = 12;
/** Seconds a scar lies there, the last of them spent fading. */
export const SCAR_LIFE = 11;
const FADE = 3.5;
const NX = 6; // cells across a sheet
const NZ = 12; // cells along it
const CLODS = 12;
const SHEET = (NX + 1) * (NZ + 1);
const CLOD = 24; // corners of one lump: eight faces, each its own shade
const VERTS = SHEET + CLODS * CLOD;
const INDICES = NX * NZ * 6 + CLODS * CLOD;
/** Most triangles this can ever add to a frame. */
export const SCAR_TRIS = (SCARS * INDICES) / 3;
const UNTHROWN = 1e6;
const G = 13; // a little heavier than life, as the game's particles are

type GroundAt = (x: number, z: number) => number;

/** The same number for the same place and index: scars do not touch the game's own dice. */
const dice = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** `along`: how far down a charge's lane it lies, 0..1; it is thrown when the body gets there. */
export type Clod = { from: [number, number, number]; land: [number, number, number]; rest: [number, number, number]; fly: number; hop: number; along: number; size: number };

/** Where the earth goes: out of a slam in every direction, up and aside from a charge as the body passes. */
export function throwClods(m: Mark, y: number, seed: number, ground: GroundAt): Clod[] {
  const out: Clod[] = [];
  const fx = Math.sin(m.yaw);
  const fz = Math.cos(m.yaw);
  const n = m.shape === 1 ? 5 : CLODS;
  for (let i = 0; i < n; i++) {
    const r = (k: number) => dice(seed + i * 7.31, k);
    let x: number, z: number, dx: number, dz: number, along = 0;
    if (m.shape === 0) {
      const a = ((i + r(1) * 0.8) / n) * Math.PI * 2;
      dx = Math.sin(a);
      dz = Math.cos(a);
      const s = m.size * (0.15 + 0.35 * r(2));
      x = m.x + dx * s;
      z = m.z + dz * s;
    } else if (m.shape === 1) {
      const a = m.yaw + (r(1) * 2 - 1) * m.half * 0.7;
      dx = Math.sin(a);
      dz = Math.cos(a);
      x = m.x + dx * m.size * 0.7;
      z = m.z + dz * m.size * 0.7;
    } else {
      along = (i + r(1)) / n;
      const side = i % 2 ? 1 : -1;
      dx = fz * side * 0.8 - fx * 0.35;
      dz = -fx * side * 0.8 - fz * 0.35;
      x = m.x + fx * m.size * along + fz * side * m.width * 0.3;
      z = m.z + fz * m.size * along - fx * side * m.width * 0.3;
    }
    // the broader the blow, the bigger and the further the pieces
    const might = Math.min(1.5, 0.55 + (m.shape === 2 ? m.width : m.size * 0.5) * 0.35);
    const fly = (0.38 + 0.4 * r(3)) * Math.sqrt(might);
    const reach = (0.5 + 1.5 * r(4)) * might;
    const lx = x + dx * reach;
    const lz = z + dz * reach;
    const rx = lx + dx * reach * 0.22;
    const rz = lz + dz * reach * 0.22;
    const on = (px: number, pz: number) => { const g = ground(px, pz); return Math.abs(g - y) < 1.5 ? g : y; };
    out.push({ from: [x, y + 0.05, z], land: [lx, on(lx, lz), lz], rest: [rx, on(rx, rz), rz], fly, hop: fly * 0.42, along, size: (0.06 + 0.15 * r(5) * r(6)) * might });
  }
  return out;
}

/** Height (m) of a thrown piece above the straight line between its ends, a share `k` of the way through. The shader's sum. */
export const arc = (seconds: number, k: number) => (G * seconds * seconds * k * (1 - k)) / 2;

const LUMP = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const FACES = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [0, 4, 3], [4, 1, 3], [1, 5, 3], [5, 0, 3]];

/** Red and orange are the colours of a body's own blow; anything else is a power, and burns longer. */
const bodily = (c: THREE.Color) => c.r > 0.35 && c.g < 0.32 && c.b < 0.2;

export class StrikeScars {
  /** The height of the ground, given each frame by whoever draws bodies on it (engine/dusk.ts). */
  static ground: GroundAt | null = null;
  /** x: how wet the ground is, 0..1; y: how hard it rains now. */
  static readonly wet = { value: new THREE.Vector2() };
  /** Slams landed since they were last asked for, for what they throw up (engine/spray.ts). */
  static readonly slams: { x: number; z: number; size: number }[] = [];
  readonly mesh: THREE.Mesh;
  private time: { value: number };
  private ends = new Float64Array(SCARS).fill(-Infinity);
  private born = new Float64Array(SCARS);
  private got = new Float64Array(SCARS);
  private serial = new Int32Array(SCARS);
  private made = 0;
  private a: Record<"position" | "normal" | "aL" | "aShape" | "aWhen" | "aGlow" | "aLand" | "aRest", THREE.BufferAttribute>;

  constructor(parent: THREE.Object3D, time: { value: number }) {
    this.time = time;
    const geo = new THREE.BufferGeometry();
    const attr = (n: number) => new THREE.BufferAttribute(new Float32Array(SCARS * VERTS * n), n).setUsage(THREE.DynamicDrawUsage);
    this.a = {
      position: attr(3), // a sheet: where it lies; a clod: where it starts
      normal: attr(3),
      aL: attr(4), // a sheet: metres across, metres along, how much shows; a clod: its corner, w = size
      aShape: attr(4), // shape, size, half-angle or half-width, seed; a clod is shape 9
      aWhen: attr(4), // born, 0, how far down its lane the body has got (0..1), when a clod was thrown (seconds after)
      aGlow: attr(4), // colour, seconds
      aLand: attr(4), // a clod's first landing, w = seconds in the air
      aRest: attr(4), // where it lies, w = seconds of the hop
    };
    for (const [k, v] of Object.entries(this.a)) geo.setAttribute(k, v);
    const idx = new Uint16Array(SCARS * INDICES);
    let o = 0;
    for (let s = 0; s < SCARS; s++) {
      const b = s * VERTS;
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const p = b + j * (NX + 1) + i;
        const q = p + NX + 1;
        idx.set([p, q, p + 1, p + 1, q, q + 1], o);
        o += 6;
      }
      for (let c = 0; c < CLODS * CLOD; c++) idx[o++] = b + SHEET + c;
    }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = tag(new THREE.Mesh(geo, scarMaterial(time)), "fx");
    this.mesh.name = "strike-scars";
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2; // over the contact shadows, under the marks
    this.mesh.visible = false;
    // the frame that finds the last scar gone puts the mesh away
    this.mesh.onAfterRender = () => this.rest();
    parent.add(this.mesh);
  }

  /** Breaks the ground under a mark. A lane opens only as `run` says its body has come. Returns a handle for `run`. */
  add(m: Mark, y: number, color: number): number {
    const now = this.time.value;
    let s = 0;
    for (let i = 0; i < SCARS; i++) {
      if (this.ends[i] <= now) { s = i; break; }
      if (this.ends[i] < this.ends[s]) s = i;
    }
    const serial = ++this.made;
    this.serial[s] = serial;
    this.born[s] = now;
    this.got[s] = m.shape === 2 ? 0 : 1;
    this.ends[s] = now + SCAR_LIFE;
    this.lay(s, m, y, color, now, Math.floor(dice(m.x + serial, m.z) * 64));
    if (m.shape === 0 && StrikeScars.slams.length < 8) StrikeScars.slams.push({ x: m.x, z: m.z, size: m.size });
    this.mesh.visible = true;
    this.rest();
    return serial;
  }

  /** The body has come this far (0..1) down its lane: the furrow reaches there, and throws what it passed. */
  run(handle: number, far: number) {
    const s = this.serial.indexOf(handle);
    if (s < 0 || !(far > this.got[s])) return;
    this.got[s] = Math.min(1, far);
    const { aWhen, aShape } = this.a;
    const b = s * VERTS;
    for (let v = b; v < b + VERTS; v++) {
      aWhen.setZ(v, this.got[s]);
      if (v >= b + SHEET && aWhen.getW(v) >= UNTHROWN && aShape.getZ(v) <= this.got[s]) aWhen.setW(v, this.time.value - this.born[s]);
    }
    aWhen.addUpdateRange(b * 4, VERTS * 4);
    aWhen.needsUpdate = true;
  }

  /** How many scars show now. */
  get count() {
    let n = 0;
    for (const e of this.ends) if (e > this.time.value) n++;
    return n;
  }

  private rest() {
    let top = 0;
    for (let i = 0; i < SCARS; i++) if (this.ends[i] > this.time.value) top = i + 1;
    this.mesh.geometry.setDrawRange(0, top * INDICES);
    this.mesh.visible = top > 0;
  }

  private lay(s: number, m: Mark, y0: number, color: number, now: number, seed: number) {
    const { position, normal, aL, aShape, aWhen, aGlow, aLand, aRest } = this.a;
    const ground: GroundAt = StrikeScars.ground ?? (() => y0);
    const under = ground(m.x, m.z);
    const y = Math.abs(under - y0) < 1.5 ? under : y0;
    const at = (x: number, z: number) => (y === under ? ground(x, z) : y);
    const sin = Math.sin(m.yaw);
    const cos = Math.cos(m.yaw);
    const c = new THREE.Color(color);
    const own = bodily(c);
    const burn = own ? (m.shape === 0 ? 0.6 : 0) : 2.2;
    const lane = m.shape === 2;
    const wide = lane ? m.width : m.size;
    const from = lane ? -0.3 : -m.size;
    const long = lane ? m.size + 0.3 : m.size * 2;
    const b = s * VERTS;
    const up = new THREE.Vector3();
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const v = b + j * (NX + 1) + i;
      const lx = ((i / NX) * 2 - 1) * wide;
      const lz = from + (j / NZ) * long;
      const x = m.x + cos * lx + sin * lz;
      const z = m.z - sin * lx + cos * lz;
      const h = at(x, z);
      // a drop or a wall beside the blow is another floor: nothing is drawn over the edge
      const step = Math.abs(h - y);
      const shows = step < 0.45 + 0.7 * Math.hypot(lx, lz) ? 1 : 0;
      const e = 0.3;
      up.set(at(x - e, z) - at(x + e, z), 2 * e, at(x, z - e) - at(x, z + e)).normalize();
      if (up.y < 0.5) up.set(0, 1, 0);
      position.setXYZ(v, x, (shows ? h : y) + 0.035, z);
      normal.setXYZ(v, up.x, up.y, up.z);
      aL.setXYZW(v, lx, lz, shows, 0);
      aShape.setXYZW(v, m.shape, m.size, lane ? m.width : m.half, seed);
      aWhen.setXYZW(v, now, 0, lane ? 0 : 1, 0);
      aGlow.setXYZW(v, c.r, c.g, c.b, burn);
    }
    const clods = throwClods(m, y, seed, at);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
    for (let k = 0; k < CLODS; k++) {
      const d = clods[k];
      // no two lumps alike
      const lump = LUMP.map((p, i) => new THREE.Vector3().fromArray(p).multiplyScalar(0.55 + 0.65 * dice(seed + k, i)));
      for (let f = 0; f < 8; f++) {
        A.copy(lump[FACES[f][0]]); B.copy(lump[FACES[f][1]]); C.copy(lump[FACES[f][2]]);
        N.copy(B).sub(A).cross(C.clone().sub(A)).normalize();
        [A, B, C].forEach((p, e) => {
          const v = b + SHEET + k * CLOD + f * 3 + e;
          position.setXYZ(v, ...(d?.from ?? [m.x, y, m.z]));
          normal.setXYZ(v, N.x, N.y, N.z);
          aL.setXYZW(v, p.x, p.y, p.z, d?.size ?? 0);
          aShape.setXYZW(v, 9, m.size, d?.along ?? 0, seed + k);
          aWhen.setXYZW(v, now, 0, lane ? 0 : 1, lane ? UNTHROWN : 0);
          aGlow.setXYZW(v, c.r, c.g, c.b, 0);
          aLand.setXYZW(v, ...(d?.land ?? [0, 0, 0]), d?.fly ?? 1);
          aRest.setXYZW(v, ...(d?.rest ?? [0, 0, 0]), d?.hop ?? 1);
        });
      }
    }
    for (const at of Object.values(this.a)) {
      at.addUpdateRange(b * at.itemSize, VERTS * at.itemSize);
      at.needsUpdate = true;
    }
  }
}

function scarMaterial(time: { value: number }) {
  const mat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNow = time;
    sh.uniforms.uWet = StrikeScars.wet;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", /* glsl */ `#include <common>
        uniform float uNow;
        attribute vec4 aL; attribute vec4 aShape; attribute vec4 aWhen; attribute vec4 aGlow; attribute vec4 aLand; attribute vec4 aRest;
        varying vec4 vL; varying vec4 vShape; varying vec3 vWhen; varying vec4 vGlow;
        vec3 tumble( vec3 p, float a, float s ) {
          vec3 k = normalize( vec3( sin( s * 3.1 ), 0.4, cos( s * 5.7 ) ) );
          return p * cos( a ) + cross( k, p ) * sin( a ) + k * dot( k, p ) * ( 1.0 - cos( a ) );
        }`)
      .replace("#include <beginnormal_vertex>", /* glsl */ `#include <beginnormal_vertex>
        float age = uNow - aWhen.x;
        float gone = smoothstep( ${(SCAR_LIFE - FADE).toFixed(2)}, ${SCAR_LIFE.toFixed(2)}, age );
        float t = age - aWhen.w;
        float turn = min( t, aLand.w + aRest.w ) * ( 5.0 + 4.0 * fract( aShape.w * 1.7 ) ) + aShape.w;
        if ( aShape.x > 8.0 ) objectNormal = tumble( objectNormal, turn, aShape.w );`)
      .replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
        vL = aL; vShape = aShape; vWhen = vec3( age, aWhen.z, 1.0 - gone ); vGlow = aGlow;
        if ( aShape.x > 8.0 ) {
          float a = clamp( t / aLand.w, 0.0, 1.0 );
          float h = clamp( ( t - aLand.w ) / aRest.w, 0.0, 1.0 );
          transformed = mix( mix( position, aLand.xyz, a ), aRest.xyz, h );
          transformed.y += ${(G / 2).toFixed(2)} * ( aLand.w * aLand.w * a * ( 1.0 - a ) + aRest.w * aRest.w * h * ( 1.0 - h ) );
          // not thrown yet, or gone: no size at all. It lies half sunk, and sinks away
          float size = aL.w * step( 0.0, t ) * step( age, ${SCAR_LIFE.toFixed(2)} );
          transformed += tumble( aL.xyz * vec3( 1.0, 0.7, 1.0 ), turn, aShape.w ) * size;
          transformed.y += size * ( 0.25 - 1.5 * gone );
        } else if ( age > ${SCAR_LIFE.toFixed(2)} ) transformed = vec3( 0.0 );`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        varying vec4 vL; varying vec4 vShape; varying vec3 vWhen; varying vec4 vGlow;
        uniform vec2 uWet; uniform float uNow;
        float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
        float vn( vec2 p ) {
          vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y );
        }
        // how deep the ground is broken (x), how much turned earth lies on it (y)
        vec2 broken( vec2 p, float shape, float size, float w, float seed, float front ) {
          float n = vn( p * 2.3 + seed ), f = vn( p * 9.0 + seed * 1.7 );
          if ( shape < 0.5 ) {
            float d = length( p ), s = d / size;
            float a = atan( p.x, p.y ) / 6.2831853 + 0.5;
            float bend = ( vn( vec2( d * 2.6, seed ) ) - 0.5 ) * 0.5 / max( d, 0.5 ) + ( f - 0.5 ) * 0.05;
            float k = ( a + bend * 0.16 ) * 11.0;
            float id = mod( floor( k ), 11.0 );
            float off = ( abs( fract( k ) - 0.5 - ( h21( vec2( id, seed ) ) - 0.5 ) * 0.5 ) ) * d * 6.2831853 / 11.0;
            float reach = 0.55 + 0.42 * h21( vec2( id + 3.0, seed ) );
            float split = ( 1.0 - smoothstep( 0.0, 0.19 * max( 0.0, 1.0 - s / reach ) + 0.02, off ) ) * ( 1.0 - smoothstep( reach - 0.08, reach, s ) );
            float rd = abs( s - 0.42 - ( n - 0.5 ) * 0.22 ) * size;
            split = max( split, ( 1.0 - smoothstep( 0.0, 0.06, rd ) ) * step( 0.42, vn( vec2( a * 14.0, seed ) ) ) * 0.85 );
            float pit = 1.0 - smoothstep( 0.1, 0.44, s + ( n - 0.5 ) * 0.3 + ( f - 0.5 ) * 0.1 );
            float spill = ( 1.0 - smoothstep( 0.45, 0.95, s + ( n - 0.5 ) * 0.5 ) ) * smoothstep( 0.3, 0.75, f * 0.6 + n * 0.5 );
            return vec2( max( split, pit * 0.75 ), spill );
          }
          if ( shape < 1.5 ) {
            float d = length( p ), a = atan( p.x, p.y );
            float ends = 1.0 - smoothstep( w * 0.35, w * 0.8, abs( a + ( n - 0.5 ) * 0.3 ) );
            float r = d / size + ( n - 0.5 ) * 0.03, cut = 0.0;
            // two claw-like strokes, each with its own start, sweep and weight
            for ( int i = 0; i < 2; i ++ ) {
              float o = h21( vec2( float( i ) + 5.0, seed ) ) - 0.5;
              float sweep = ( a - o * w * 0.6 ) / ( w * ( 0.4 + 0.25 * abs( o ) ) );
              float body = max( 0.0, 1.0 - sweep * sweep );
              cut = max( cut, ( 1.0 - smoothstep( 0.0, 0.11 * body + 0.001, abs( r - 0.64 - 0.2 * float( i ) - o * 0.1 - 0.05 * sweep ) * size ) ) * step( 0.01, body ) );
            }
            return vec2( cut * smoothstep( 0.1, 0.35, f ), ends * 0.35 * smoothstep( 0.5, 0.8, f ) * step( 0.5, r ) * step( r, 0.95 ) );
          }
          float v = p.y / size;
          float behind = front * size - p.y + ( f - 0.5 ) * 0.25; // metres behind the body
          float ran = smoothstep( 0.0, 0.18, behind );
          float taper = smoothstep( -0.04, 0.12, v ) ;
          float sway = ( vn( vec2( p.y * 0.9, seed ) ) - 0.5 ) * 0.22;
          float side = min( abs( p.x - w * 0.3 - sway ), abs( p.x + w * 0.3 - sway ) );
          float gouge = 0.6 + 0.8 * vn( vec2( p.y * 1.7, seed + step( 0.0, p.x ) * 9.0 ) );
          float rut = 1.0 - smoothstep( 0.05, 0.13 * gouge * taper + 0.055, side + ( f - 0.5 ) * 0.16 );
          float bank = ( 1.0 - smoothstep( 0.12, 0.42, side + ( n - 0.5 ) * 0.16 ) ) * smoothstep( 0.25, 0.6, f );
          // earth ploughed up ahead of it, left in a heap where it stopped
          float heap = ( 1.0 - smoothstep( 0.35, 0.95, behind ) ) * ( 1.0 - smoothstep( 0.4, 0.95, abs( p.x ) / w + ( n - 0.5 ) * 0.4 ) ) * smoothstep( 0.25, 0.6, f );
          float edge = 1.0 - smoothstep( 0.93, 1.0, v + ( f - 0.5 ) * 0.05 );
          return vec2( rut * smoothstep( 0.1, 0.4, gouge * taper ), max( bank * taper, heap ) ) * ran * edge;
        }`)
      .replace("#include <map_fragment>", /* glsl */ `
        const vec3 soot = vec3( 0.022, 0.014, 0.026 );
        const vec3 earth = vec3( 0.17, 0.108, 0.066 );
        const vec3 lip = vec3( 0.34, 0.235, 0.15 );
        float hot = 0.0;
        if ( vShape.x > 8.0 ) diffuseColor = vec4( mix( earth, lip, 0.8 * fract( vShape.w * 2.3 ) ), 1.0 );
        else {
          // a varying is only nearly the same at every pixel, and a hash of it would not be: whole numbers
          float seed = floor( vShape.w + 0.5 );
          vec2 g = broken( vL.xy, vShape.x, vShape.y, vShape.z, seed, vWhen.y );
          float grain = vn( vL.xy * 17.0 + seed );
          // a pale broken lip stands along every edge the ground has split on
          float raised = smoothstep( 0.02, 0.22, g.x ) * ( 1.0 - smoothstep( 0.3, 0.62, g.x ) );
          diffuseColor.rgb = mix( mix( earth * ( 0.6 + 0.9 * grain ), lip, raised * smoothstep( 0.2, 0.9, grain ) ), soot, smoothstep( 0.25, 0.8, g.x ) );
          float pool = 0.0;
          if ( uWet.x > 0.01 ) {
            diffuseColor.rgb *= 1.0 - 0.45 * uWet.x;
            // it runs into the deepest first and rises
            float level = uWet.x * smoothstep( 0.4, 2.8, vWhen.x );
            pool = smoothstep( 1.0 - 0.75 * level, 1.12 - 0.75 * level, g.x );
            float ring = 0.0;
            vec2 c = vL.xy * 1.9 + seed;
            float tick = uNow * 1.6 + h21( floor( c ) + 0.5 ) * 7.0;
            vec2 o = fract( c ) - 0.5 - ( vec2( h21( floor( c ) + floor( tick ) ), h21( floor( c ) - floor( tick ) ) ) - 0.5 ) * 0.4;
            ring = ( 1.0 - smoothstep( 0.0, 0.05, abs( length( o ) - fract( tick ) * 0.45 ) ) ) * ( 1.0 - fract( tick ) ) * uWet.y * step( 0.55, h21( floor( c ) + floor( tick ) * 1.3 ) );
            float sky = 0.5 + 0.5 * vn( vL.xy * 1.4 + vec2( uNow * 0.12, seed ) );
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.15, 0.165, 0.195 ) * ( 0.45 + 1.1 * sky ) + vec3( 0.2, 0.21, 0.23 ) * ring, pool * 0.9 );
          }
          diffuseColor.a = clamp( max( smoothstep( 0.0, 0.5, g.x ) * 0.92, g.y * 0.78 ), 0.0, 1.0 ) * vL.z * vWhen.z;
          hot = vGlow.w > 0.0 ? smoothstep( 0.35, 1.0, g.x ) * pow( max( 0.0, 1.0 - vWhen.x / vGlow.w ), 1.6 ) * ( 1.0 - pool ) : 0.0;
          if ( diffuseColor.a < 0.01 ) discard;
        }`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vGlow.rgb * hot * 1.3;");
  };
  mat.customProgramCacheKey = () => "strike-scars";
  return mat;
}
