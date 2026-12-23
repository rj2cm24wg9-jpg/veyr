import * as THREE from "three";
import { StrikeScars } from "./scars.ts";
import { type Bit, CLOD, damp, GRAVITY, kick, SLID, SPRAY, STEPPED } from "./spray.ts";
import { MARK, PRINTS, SOAK, soakOf, Tracks, type Underfoot, type Walker } from "./tracks.ts";
import { Shallows } from "./shallows.ts";
import { DAMP, DAMPS, DROPS, Wading, WAKES, type Mark } from "./wade.ts";

/**
 * PAINTED-DUSK-01: the look of the light, for the pictures that have no post chain of their own.
 *
 * Low draws straight to the screen, so it never had the colour grade Medium and High get (engine/post.ts): its shade
 * went to olive black. This folds the same idea into the tone curve every material already runs: shade opens toward
 * violet, light leans to amber, with a little more colour. No pass, no draw call and no texture read are added.
 */

/** `c` is a tone-mapped colour, 0..1 and still linear; the arithmetic is done on its square root, close to what is seen.
 * Guarded, because three.js puts its tone curve into every program drawn to the screen, the fire layer's own included. */
export const DUSK_GLSL = /* glsl */ `
#ifndef DUSK_GRADE
#define DUSK_GRADE
vec3 duskGrade( vec3 c ) {
	vec3 g = sqrt( clamp( c, 0.0, 1.0 ) );
	float l = dot( g, vec3( 0.2126, 0.7152, 0.0722 ) );
	float shade = 1.0 - smoothstep( 0.0, 0.45, l );
	g += vec3( 0.030, 0.026, 0.038 ) * shade * shade + g * shade * vec3( 0.20, 0.19, 0.23 );
	g = mix( vec3( dot( g, vec3( 0.2126, 0.7152, 0.0722 ) ) ), g, 1.04 );
	g = ( g - 0.5 ) * 1.05 + 0.5;
	g += mix( vec3( -0.003, -0.005, 0.010 ), vec3( 0.024, 0.008, -0.022 ), smoothstep( 0.15, 0.8, l ) );
	g = clamp( g, 0.0, 1.0 );
	return g * g;
}
#endif`;

/** The same grade in numbers, for the tests. */
export function duskGrade(c: readonly [number, number, number]): [number, number, number] {
  const cl = (v: number) => Math.min(1, Math.max(0, v));
  const ss = (a: number, b: number, x: number) => {
    const t = cl((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const lum = (g: number[]) => g[0] * 0.2126 + g[1] * 0.7152 + g[2] * 0.0722;
  let g = c.map((v) => Math.sqrt(cl(v)));
  const l = lum(g);
  const shade = 1 - ss(0, 0.45, l);
  const add = [0.03, 0.026, 0.038];
  const mul = [0.2, 0.19, 0.23];
  g = g.map((v, i) => v + add[i] * shade * shade + v * shade * mul[i]);
  const l2 = lum(g);
  g = g.map((v) => l2 + (v - l2) * 1.04);
  g = g.map((v) => (v - 0.5) * 1.05 + 0.5);
  const cool = [-0.003, -0.005, 0.01];
  const warm = [0.024, 0.008, -0.022];
  const t = ss(0.15, 0.8, l);
  return g.map((v, i) => cl(v + cool[i] + (warm[i] - cool[i]) * t) ** 2) as [number, number, number];
}

/** Folds the grade into three.js's custom tone curve. Call before the first material compiles. */
export function installDuskTone(renderer: THREE.WebGLRenderer) {
  const bare = "vec3 CustomToneMapping( vec3 color ) { return color; }";
  const src = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (src.includes(bare)) THREE.ShaderChunk.tonemapping_pars_fragment = src.replace(bare, `${DUSK_GLSL}\nvec3 CustomToneMapping( vec3 color ) { return duskGrade( ACESFilmicToneMapping( color ) ); }`);
  renderer.toneMapping = THREE.CustomToneMapping;
}

/**
 * Leaves let light through. A two-sided material turns its normals over on the back of each face, so a frond modelled
 * to be lit from above was lit from below on every face seen from behind, and read as a black cut-out. This keeps the
 * normal the geometry was given, on both sides.
 */
export function leafy<T extends THREE.Material>(mat: T): T {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      THREE.ShaderChunk.normal_fragment_begin.replace("float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;", "float faceDirection = 1.0;"),
    );
  };
  mat.customProgramCacheKey = () => `${prevKey?.call(mat) ?? ""}|leafy`;
  return mat;
}

/** Where the player stands in the camera's own space; all zero (first person, menus) opens nothing. */
const see = { value: new THREE.Vector3() };
const eyeline = new THREE.Vector3();

/** Tells the leaves where the player is this frame, `null` when nobody has to be seen. */
export function lookAtPlayer(camera: THREE.Camera, at: { x: number; y: number; z: number } | null) {
  if (at) see.value.copy(eyeline.set(at.x, at.y, at.z).applyMatrix4(camera.matrixWorldInverse));
  else see.value.set(0, 0, 0);
}

/** How much of a leaf goes, 0..1: `along` metres out from the eye and `side` metres off the line to a player `dist` out. */
export function opening(along: number, side: number, dist: number) {
  const ss = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  if (dist < 1.5) return 0;
  return Math.max((1 - ss(dist - 1.6, dist - 0.6, along)) * (1 - ss(1.1, 2.4, side)), 1 - ss(1.2, 3, Math.hypot(along, side)));
}

/**
 * A tree between the camera and the player opens up around them, so a fight under the canopy can be read: its leaves
 * thin out in a fine stipple along the line of sight and against the lens. No blending, no sorting, no draw call.
 */
export function seeThrough<T extends THREE.Material>(mat: T): T {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.uniforms.uSee = see;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uSee;")
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
	float seeL = length( uSee );
	if ( seeL > 1.5 ) {
		vec3 seeD = uSee / seeL;
		float along = dot( - vViewPosition, seeD );
		float side = length( - vViewPosition - seeD * along );
		float open = max( ( 1.0 - smoothstep( seeL - 1.6, seeL - 0.6, along ) ) * ( 1.0 - smoothstep( 1.1, 2.4, side ) ), 1.0 - smoothstep( 1.2, 3.0, length( vViewPosition ) ) );
		// a hollow trunk shows its dark inside: the far wall goes first, then the stipple
		if ( open > 0.2 && ! gl_FrontFacing ) discard;
		if ( smoothstep( 0.0, 0.7, open ) * 0.93 > fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ) ) discard;
	}`);
  };
  mat.customProgramCacheKey = () => `${prevKey?.call(mat) ?? ""}|see`;
  return mat;
}

/** Rings, foam, wet prints and drops: the same quads and shader as ContactShadows, in a mesh that is drawn after water. */
class Wakes {
  readonly mesh: THREE.InstancedMesh;
  private kind = new THREE.InstancedBufferAttribute(new Float32Array((WAKES + DAMPS + DROPS) * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private ends = new Float64Array(WAKES + DAMPS + DROPS);
  private next = { wake: 0, damp: 0, drop: 0 };
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  private parent: THREE.Object3D;

  constructor(parent: THREE.Object3D, mat: THREE.ShaderMaterial) {
    this.parent = parent;
    const g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    g.setAttribute("aKind", this.kind);
    this.mesh = new THREE.InstancedMesh(g, mat, WAKES + DAMPS + DROPS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage).array.fill(0);
    this.mesh.name = "wakes";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    parent.add(this.mesh);
  }

  lay(p: Mark, y: number, now: number) {
    const i = p.mark < DAMP ? this.next.wake++ % WAKES : WAKES + (this.next.damp++ % DAMPS);
    this.m.compose(this.p.set(p.x, y + 0.03, p.z), this.q.setFromAxisAngle(this.up, p.yaw), this.s.set(p.wide, 1, p.long));
    this.mesh.setMatrixAt(i, this.m);
    this.put(i, p.mark + p.seed * 0.99, now, p.lasts, p.flank ? 1 : 0);
  }

  toss(b: Bit, y: number, now: number) {
    const i = WAKES + DAMPS + (this.next.drop++ % DROPS);
    this.mesh.instanceMatrix.array.set([b.vx, b.vy, b.vz, 0, b.size, b.grow, 0, 0, 0, 0, 0, 0, b.x, y + b.y, b.z, 1], i * 16);
    this.put(i, b.mark + b.seed * 0.99, now, b.lasts, b.tint);
  }

  private put(i: number, kind: number, now: number, lasts: number, tint: number) {
    this.kind.setXYZW(i, kind, now, lasts, tint);
    this.ends[i] = now + lasts;
    this.mesh.instanceMatrix.needsUpdate = this.kind.needsUpdate = true;
  }

  /** Draws as far as the last one still to be seen; nothing at all once they have gone. */
  show(now: number) {
    let n = this.ends.length;
    while (n > 0 && this.ends[n - 1] <= now) n--;
    this.mesh.count = n;
    this.mesh.visible = n > 0;
  }

  dispose() {
    this.parent.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

/** `far`: too far off for a shadow to be seen under it, near enough to leave tracks. */
export type Standing = Walker & { yaw: number; long?: number; far?: boolean };

/** Most bodies grounded at once; the nearest come first from the caller. */
const MAX = 40;

/**
 * The soft dark under everything that stands. Low has no shadows at all, so bodies floated; this is one instanced quad
 * for the whole scene (one draw call, two triangles a body), and under real shadows it is only a hint. The prints those
 * bodies leave (engine/tracks.ts) are more of the same quads: the shadows have the first places, the prints those after, and last
 * what a sliding body throws up (engine/spray.ts), which stands up to face the camera and flies by itself in the shader.
 */
export class ContactShadows {
  readonly mesh: THREE.InstancedMesh;
  private mat: THREE.ShaderMaterial;
  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private turn = new THREE.Quaternion();
  private n = new THREE.Vector3();
  private s = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private tracks = new Tracks();
  /** what each quad is: mark (0 a shadow) and in its fraction a number of its own, when it was made, how long it lasts dry, how much rain had fallen by then */
  private kind = new THREE.InstancedBufferAttribute(new Float32Array((MAX + PRINTS + SPRAY) * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private ends = new Float64Array(PRINTS);
  private drowns = new Float64Array(PRINTS);
  private lands = new Float64Array(SPRAY);
  private thrown = 0;
  private trod = 0;
  private where = 0;
  private wet = 0;
  /** FORD-01: what lies on water has to be drawn after it. Made when someone first wades, and one more draw call only while it shows. */
  private over: Wakes | null = null;
  private shallows = new Shallows();
  private wading = new Wading();
  private look = 0;
  private dice = 0;
  private roll = () => {
    const s = Math.sin(++this.dice * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  private at = 0;
  private shown = 0;

  private parent: THREE.Object3D;

  constructor(parent: THREE.Object3D) {
    this.parent = parent;
    const g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    g.setAttribute("aKind", this.kind);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0.6 }, uNow: { value: 0 }, uRain: { value: 0 }, uDay: { value: 1 }, uWet: StrikeScars.wet },
      vertexShader: /* glsl */ `
        attribute vec4 aKind; uniform float uNow; uniform float uRain;
        varying vec2 vP; varying float vFar; varying vec2 vKind; varying float vWash; varying vec3 vTint;
        void main() {
          vTint = vec3( 0.0 );
          vP = position.xz;
          vKind = vec2( floor( aKind.x ), fract( aKind.x ) );
          // by the whole number: the roll behind the point would carry half the scrapes over
          if ( vKind.x > 6.5 && vKind.x < 8.5 ) {
            // the matrix of these holds no turn: how fast it was thrown, its size and growth, and where from
            float age = uNow - aKind.y;
            float t = age / aKind.z;
            bool puff = aKind.x < ${CLOD.toFixed(1)};
            vec3 c = instanceMatrix[3].xyz + instanceMatrix[0].xyz * ( puff ? ( 1.0 - exp( -3.2 * age ) ) / 3.2 : age );
            if ( ! puff ) c.y -= ${(GRAVITY / 2).toFixed(2)} * age * age;
            float size = instanceMatrix[1].x + ( puff ? instanceMatrix[1].y * ( 1.0 - exp( -3.0 * t ) ) : 0.0 );
            if ( t < 0.0 || t >= 1.0 ) size = 0.0;
            float turn = vKind.y * 6.2831853 + ( puff ? 0.0 : age * 9.0 );
            vP = position.xz;
            vWash = t;
            vTint = aKind.w < 0.5 ? vec3( 0.36, 0.26, 0.16 ) : aKind.w < 1.5 ? vec3( 0.10, 0.13, 0.03 ) : aKind.w < 2.5 ? vec3( 0.22, 0.195, 0.18 ) : aKind.w < 3.5 ? vec3( 0.062, 0.046, 0.036 ) : aKind.w < 4.5 ? vec3( 0.17, 0.195, 0.23 ) : vec3( 0.36, 0.25, 0.14 );
            if ( ! puff && aKind.w < 0.5 ) vTint *= 0.35;
            vec4 b = viewMatrix * vec4( c, 1.0 );
            vec2 o = vec2( position.x, - position.z ) * size;
            b.xy += puff ? o : vec2( o.x * cos( turn ) - o.y * sin( turn ), o.x * sin( turn ) + o.y * cos( turn ) );
            vFar = 1.0 - smoothstep( 24.0, 36.0, - b.z );
            gl_Position = projectionMatrix * b;
            return;
          }
          if ( vKind.x > 12.5 ) {
            // rings spread and foam drifts apart as they age; wet prints dry
            vWash = clamp( ( uNow - aKind.y ) / aKind.z, 0.0, 1.0 );
            vTint.x = aKind.w;
            float spread = vKind.x < 13.5 ? mix( 0.22, 1.0, sqrt( vWash ) ) : vKind.x < 14.5 ? mix( 0.75, 1.25, vWash ) : 1.0;
            vec4 w = viewMatrix * instanceMatrix * vec4( position * spread, 1.0 );
            vFar = ( 1.0 - smoothstep( 20.0, 32.0, - w.z ) ) * step( vWash, 0.999 );
            gl_Position = projectionMatrix * w;
            return;
          }
          // 0 dry, 1 washed out; it spreads as it goes, blood the most
          vWash = vKind.x < 0.5 ? 0.0 : clamp( ( uRain - aKind.w ) / ( vKind.x > 11.5 ? ${SOAK.heap.toFixed(1)} : vKind.x > 10.5 ? ${SOAK.scratch.toFixed(1)} : vKind.x > 9.5 ? ${SOAK.scuff.toFixed(1)} : vKind.x > 8.5 ? ${SOAK.fall.toFixed(1)} : vKind.x > 5.5 ? ${SOAK.skid.toFixed(1)} : vKind.x > 4.5 ? ${SOAK.blood.toFixed(1)} : ${SOAK.print.toFixed(1)} ), 0.0, 1.0 );
          vec4 v = viewMatrix * instanceMatrix * vec4( position.x * ( 1.0 + vWash * ( vKind.x > 4.5 && vKind.x < 5.5 ? 0.8 : 0.25 ) ), position.y, position.z * ( 1.0 + vWash * ( vKind.x > 4.5 && vKind.x < 5.5 ? 0.8 : 0.0 ) ), 1.0 );
          vFar = 1.0 - smoothstep( 22.0, 34.0, -v.z );
          if ( aKind.x > 0.5 ) vFar = ( 1.0 - smoothstep( 20.0, 32.0, -v.z ) ) * ( 1.0 - smoothstep( 0.75, 1.0, ( uNow - aKind.y ) / aKind.z ) ) * ( 1.0 - smoothstep( 0.1, 1.0, vWash ) );
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uA; uniform float uDay; uniform vec2 uWet; varying vec2 vP; varying float vFar; varying vec2 vKind; varying float vWash; varying vec3 vTint;
        // an oval pressed at c, r across and long: 1 inside, soft at the rim, and softer as rain works at it
        float dent( vec2 p, vec2 c, vec2 r ) { return 1.0 - smoothstep( 0.55 - 0.55 * vWash, 1.0, length( ( p - c ) / r ) ); }
        void main() {
          if ( vKind.x > 12.5 ) {
            float s = vKind.y * 6.2831853;
            float left = 1.0 - vWash;
            vec3 c = vec3( 0.0 ); float a = 0.0;
            if ( vKind.x < 13.5 ) {
              // a painted ring, broken here and there: amber where it leans to the light, violet behind its crest
              float r = length( vP ); float t = atan( vP.y, vP.x );
              // of a wake only the flanks, drawn out backwards, each length running into the next
              float gap = vTint.x > 0.5
                ? smoothstep( 0.62, 0.9, abs( vP.x ) / max( r, 0.01 ) ) * smoothstep( -1.0, -0.5, vP.y ) * ( 1.0 - smoothstep( 0.1, 0.6, vP.y ) ) * 0.85
                : ( 0.62 + 0.38 * sin( t * 3.0 + s ) * sin( t * 5.0 - s * 2.0 ) ) * 0.8;
              r = vTint.x > 0.5 ? abs( vP.x ) + 0.3 * vP.y + 0.1 : r + 0.025 * sin( t * 7.0 + s );
              float crest = 1.0 - smoothstep( 0.0, 0.11, abs( r - 0.86 ) );
              float back = 1.0 - smoothstep( 0.0, 0.14, abs( r - 0.69 ) );
              c = mix( mix( vec3( 0.2, 0.2, 0.3 ), vec3( 0.52, 0.4, 0.26 ), smoothstep( -0.5, 0.8, vP.x ) ), vec3( 0.022, 0.016, 0.045 ), step( crest, back ) );
              a = max( crest * 0.75, back * 0.4 ) * gap * left;
            } else if ( vKind.x < 14.5 ) {
              // each patch turned its own way and pulled about, or a run of them makes a chequer
              vec2 q = mat2( cos( s ), sin( s ), - sin( s ), cos( s ) ) * vP;
              q += 0.28 * vec2( sin( q.y * 4.3 + s * 3.0 ), sin( q.x * 3.7 - s * 2.0 ) );
              float f = sin( q.x * 5.0 + s ) * sin( q.y * 6.3 - s * 2.0 ) + 0.55 * sin( q.x * 12.7 + 2.0 * sin( q.y * 7.0 ) + s * 3.0 );
              a = smoothstep( 0.1 + vWash, 0.7 + vWash, f + 0.9 - 0.9 * dot( vP, vP ) ) * ( 1.0 - smoothstep( 0.5, 1.0, length( vP ) ) ) * 0.5 * left;
              c = mix( vec3( 0.3, 0.3, 0.38 ), vec3( 0.5, 0.45, 0.37 ), smoothstep( -0.4, 0.6, f ) );
            } else if ( vKind.x < 15.5 ) {
              float m = max( dent( vP, vec2( 0.0, 0.3 ), vec2( 0.8, 0.66 ) ), dent( vP, vec2( 0.0, -0.62 ), vec2( 0.6, 0.38 ) ) );
              float shine = dent( vP, vec2( 0.2, 0.42 ), vec2( 0.3, 0.26 ) ) * step( vWash, 0.6 );
              c = mix( vec3( 0.012, 0.01, 0.018 ), vec3( 0.2, 0.2, 0.25 ), shine * 0.8 );
              a = m * 0.62 * smoothstep( 0.0, 0.5, left );
            } else {
              // where the feet went: water wiped to the sides, bright along both edges
              float e = abs( vP.x + 0.1 * sin( vP.y * 3.0 + s ) ) + 0.07 * sin( vP.y * 13.0 + s * 2.0 + vP.x * 5.0 );
              float ends = smoothstep( -1.0, -0.6, vP.y ) * ( 1.0 - smoothstep( 0.7, 1.0, vP.y ) );
              float rim = 1.0 - smoothstep( 0.0, 0.2, abs( e - 0.68 ) );
              rim *= 0.55 + 0.45 * sin( vP.y * 7.0 + s * 3.0 + sign( vP.x ) );
              c = mix( vec3( 0.014, 0.012, 0.024 ), vec3( 0.19, 0.19, 0.24 ), rim );
              a = max( rim * 0.5, 0.55 * ( 1.0 - smoothstep( 0.5, 0.75, e ) ) ) * ends * smoothstep( 0.0, 0.5, left );
            }
            gl_FragColor = vec4( c * mix( 0.1, 1.0, uDay ), a * vFar );
            #include <colorspace_fragment>
            return;
          }
          if ( vKind.x > 11.5 ) {
            // earth pushed up in a crescent ahead of what slid: lit on the near side, dark beyond; scraped bare behind it
            float s = vKind.y * 6.2831853;
            float r = length( ( vP - vec2( 0.0, -0.4 ) ) / vec2( 1.0, 1.25 ) ) + 0.05 * sin( vP.x * 7.0 + s ) + 0.03 * sin( vP.x * 17.0 + s * 3.0 );
            float front = smoothstep( -0.25, 0.3, vP.y );
            float bank = smoothstep( 0.52, 0.72, r ) * ( 1.0 - smoothstep( 0.86, 1.04, r ) ) * front;
            float bare = ( 1.0 - smoothstep( 0.35, 0.75, r ) ) * smoothstep( -0.95, -0.2, vP.y );
            float pool = smoothstep( 0.35, 0.8, uWet.x ) * ( 1.0 - smoothstep( 0.3, 0.55, r ) ) * smoothstep( -0.7, -0.2, vP.y );
            vec3 c = mix( vec3( 0.2, 0.135, 0.085 ) * ( 1.0 - 0.65 * uWet.x ), vec3( 0.03, 0.02, 0.018 ), smoothstep( 0.74, 0.92, r ) );
            c = mix( vec3( 0.045, 0.03, 0.022 ), c, bank );
            c = mix( c, vec3( 0.15, 0.165, 0.195 ), pool * 0.8 );
            gl_FragColor = vec4( c * mix( 0.1, 1.0, uDay ), max( bank * 0.85, max( bare * 0.5, pool * 0.75 ) ) * vFar );
            #include <colorspace_fragment>
            return;
          }
          if ( vKind.x > 9.5 ) {
            // stone is scuffed pale, planks are scratched to the raw; the lines keep their places along the whole slide
            bool wood = vKind.x > 10.5;
            float s = vKind.y * 6.2831853;
            float m = 0.0;
            for ( int i = 0; i < 6; i ++ ) {
              float k = float( i );
              float x = -0.7 + 0.28 * k + 0.1 * sin( k * 5.3 + s );
              float w = 0.075 + 0.04 * sin( k * 2.7 + s );
              m = max( m, ( 1.0 - smoothstep( w * 0.2, w, abs( vP.x - x ) ) ) * ( 0.6 + 0.35 * sin( k * 3.7 + s ) ) );
            }
            float haze = 1.0 - smoothstep( 0.0, 1.0, abs( vP.x ) );
            // each length fades out as the next fades in
            m = max( m, haze * ( wood ? 0.15 : 0.45 ) ) * ( 1.0 - smoothstep( 0.6, 1.0, abs( vP.y ) ) );
            // wet stone shows no dust, only where the water was wiped aside
            vec3 c = wood ? vec3( 0.34, 0.23, 0.13 ) * ( 1.0 - 0.45 * uWet.x ) : mix( vec3( 0.33, 0.29, 0.25 ), vec3( 0.17, 0.19, 0.225 ), uWet.x );
            gl_FragColor = vec4( c * mix( 0.1, 1.0, uDay ), m * 0.6 * vFar );
            #include <colorspace_fragment>
            return;
          }
          if ( vKind.x > 8.5 ) {
            // where a body fell: pressed dark in the middle, a broken pale lip pushed up round it; in the wet it holds water
            float s = vKind.y * 6.2831853;
            float a = atan( vP.y, vP.x );
            float n = 0.09 * sin( a * 3.0 + s ) + 0.06 * sin( a * 7.0 + s * 2.0 ) + 0.04 * sin( a * 13.0 + s * 5.0 );
            float d = length( vP ) + n;
            float grain = 0.5 + 0.5 * sin( vP.x * 7.0 + s * 3.0 + 1.5 * sin( vP.y * 5.0 + s ) ) * sin( vP.y * 8.0 + s * 7.0 + 1.5 * sin( vP.x * 6.0 ) );
            float hollow = 1.0 - smoothstep( 0.4, 0.8, d );
            float lip = smoothstep( 0.5, 0.74, d ) * ( 1.0 - smoothstep( 0.74, 1.0, d ) ) * smoothstep( 0.15, 0.8, grain );
            float pool = smoothstep( 0.35, 0.8, uWet.x ) * ( 1.0 - smoothstep( 0.4, 0.55, d + 0.08 * grain ) );
            vec3 c = mix( vec3( 0.045, 0.03, 0.022 ) * ( 0.7 + 0.6 * grain ), vec3( 0.2, 0.135, 0.085 ) * ( 1.0 - 0.7 * uWet.x ), lip );
            c = mix( c, vec3( 0.15, 0.165, 0.195 ) * ( 0.8 + 0.35 * sin( vP.y * 2.3 + s ) ), pool * 0.85 );
            gl_FragColor = vec4( c * mix( 0.1, 1.0, uDay ), max( hollow * 0.66, max( lip * 0.62, pool * 0.85 ) ) * vFar );
            #include <colorspace_fragment>
            return;
          }
          if ( vKind.x > 6.5 ) {
            vec2 p = vec2( vP.x, - vP.y );
            float s = vKind.y * 6.2831853;
            if ( vKind.x < ${CLOD.toFixed(1)} ) {
              // a few round daubs that thin out from the edges in; lit warm from above, violet beneath
              float body = 0.0;
              for ( int i = 0; i < 4; i ++ ) {
                float k = float( i ) * 1.7 + s;
                body = max( body, 1.0 - length( p - vec2( cos( k ), sin( k ) * 0.8 ) * 0.34 ) / ( 0.56 + 0.1 * sin( k * 3.0 + s ) ) );
              }
              body = max( body, 1.0 - length( p ) / 0.75 );
              float a = smoothstep( vWash * 0.6, vWash * 0.6 + 0.55, body ) * smoothstep( 0.0, 0.08, vWash ) * ( 1.0 - vWash * vWash );
              vec3 c = vTint * mix( vec3( 0.55, 0.48, 0.66 ), vec3( 1.25, 1.12, 0.95 ), smoothstep( -0.6, 0.55, p.y + 0.25 * body ) );
              gl_FragColor = vec4( c * mix( 0.08, 1.0, uDay ), a * 0.52 * vFar );
            } else {
              // earth breaks in lumps, water in round drops you can see through
              bool drop = vTint.b > vTint.r;
              float d = drop ? length( p ) : length( p ) / ( 0.7 + 0.2 * sin( atan( p.y, p.x ) * 3.0 + s ) );
              gl_FragColor = vec4( vTint * ( 0.8 + 0.5 * p.y ) * mix( 0.1, 1.0, uDay ), ( 1.0 - smoothstep( drop ? 0.3 : 0.75, 1.0, d ) ) * ( drop ? 0.65 : 1.0 ) * vFar );
            }
            #include <colorspace_fragment>
            return;
          }
          if ( vKind.x > 0.5 ) {
            // z is forward; x is folded where the foot is the same on both sides
            vec2 p = vP; vec2 q = vec2( abs( p.x ), p.y );
            float m;
            if ( vKind.x < 1.5 ) m = max( dent( p, vec2( 0.0, 0.3 ), vec2( 0.8, 0.66 ) ), dent( p, vec2( 0.0, -0.62 ), vec2( 0.6, 0.38 ) ) );
            else if ( vKind.x < 2.5 ) m = max( dent( q, vec2( 0.4 - 0.12 * p.y, 0.1 ), vec2( 0.36, 0.86 ) ), 0.7 * dent( q, vec2( 0.42, -0.85 ), vec2( 0.17, 0.14 ) ) );
            else if ( vKind.x < 3.5 ) m = dent( p, vec2( 0.0, 0.05 ), vec2( 0.95 ) ) * ( 1.0 - dent( p, vec2( 0.0, -0.3 ), vec2( 0.52, 0.9 ) ) );
            else if ( vKind.x < 4.5 ) m = max( dent( p, vec2( 0.0, -0.38 ), vec2( 0.62, 0.5 ) ), max( dent( q, vec2( 0.27, 0.62 ), vec2( 0.24, 0.36 ) ), dent( q, vec2( 0.72, 0.2 ), vec2( 0.24, 0.34 ) ) ) );
            else if ( vKind.x > 5.5 ) {
              // two ragged ruts and the turf rubbed between them; the ends overlap the next length
              // straight where it meets the next, so a long scrape reads as one
              float w = ( 0.05 * sin( p.y * 3.0 + vKind.y * 6.2831853 ) + 0.02 * sin( p.y * 7.0 + vKind.y * 40.0 ) ) * ( 1.0 - smoothstep( 0.2, 0.6, abs( p.y ) ) );
              m = max( 1.0 - smoothstep( 0.12, 0.3, abs( q.x - 0.5 + w ) ) * ( 1.0 - 0.4 * vWash ), 0.4 * ( 1.0 - smoothstep( 0.5, 0.95, q.x + w ) ) );
              // in the wet the ruts run with water
              float deep = ( 1.0 - smoothstep( 0.05, 0.17, abs( q.x - 0.5 + w ) ) ) * smoothstep( 0.35, 0.8, uWet.x );
              m *= 0.75 * ( 1.0 - smoothstep( 0.6, 1.0, abs( p.y ) ) );
              gl_FragColor = vec4( mix( vec3( 0.013, 0.008, 0.012 ), vec3( 0.15, 0.165, 0.195 ), deep * 0.6 ) * mix( 0.1, 1.0, uDay ), m * 0.75 * vFar );
              #include <colorspace_fragment>
              return;
            }
            else {
              float s = vKind.y * 6.2831853;
              float a = atan( p.y, p.x );
              float d = length( p ) / ( 0.62 + 0.13 * sin( a * 3.0 + s ) + 0.09 * sin( a * 7.0 + s * 3.0 ) );
              m = max( 1.0 - smoothstep( 0.8 - 0.8 * vWash, 1.0, d ), dent( p, vec2( cos( s ), sin( s ) ) * 0.83, vec2( 0.13 ) ) );
              gl_FragColor = vec4( mix( vec3( 0.10, 0.006, 0.006 ), vec3( 0.13, 0.035, 0.03 ), vWash ) * mix( 0.1, 1.0, uDay ), m * 0.9 * vFar );
              #include <colorspace_fragment>
              return;
            }
            gl_FragColor = vec4( vec3( 0.013, 0.008, 0.012 ) * mix( 0.1, 1.0, uDay ), m * 0.75 * vFar );
            #include <colorspace_fragment>
            return;
          }
          float d = dot( vP, vP );
          if ( d > 1.0 ) discard;
          float a = 1.0 - d;
          gl_FragColor = vec4( 0.007, 0.005, 0.010, a * a * uA * vFar );
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(g, this.mat, MAX + PRINTS + SPRAY);
    this.mesh.instanceMatrix.array.fill(0); // an empty place has no size
    this.mesh.name = "contact-shadows";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    parent.add(this.mesh);
  }

  /** `walk` says what is underfoot, when it is and how light (0..1, nothing here is lit by the scene); without it nobody leaves tracks. */
  update(bodies: readonly Standing[], groundAt: (x: number, z: number) => number, strength: number, walk?: { now: number; day: number; /** falling now, 0..1 */ rain?: number; under: (x: number, z: number) => Underfoot }) {
    StrikeScars.ground = groundAt;
    const at = this.mesh.instanceMatrix;
    // three empties these once it has sent them: what was laid on a frame that was never drawn has to wait here
    for (const a of [at, this.kind]) {
      if (a.updateRanges.length < 64) continue;
      a.clearUpdateRanges();
      a.addUpdateRange(0, a.array.length);
    }
    const now = walk?.now ?? 0;
    if (walk) {
      this.mat.uniforms.uNow.value = now;
      this.mat.uniforms.uDay.value = walk.day;
      const fell = (this.mat.uniforms.uRain.value += Math.min(1, Math.max(0, now - this.at)) * (walk.rain ?? 0));
      // through a door into another land: its ground is as wet as its own sky, not as the last one's
      if (bodies.length) {
        if (Math.abs(bodies[0].x - this.where) > 300) this.look = 0;
        if (Math.abs(bodies[0].x - this.where) > 300) this.wet = (walk.rain ?? 0) > 0.02 ? 1 : 0;
        this.where = bodies[0].x;
      }
      this.wet = damp(this.wet, walk.rain ?? 0, Math.min(1, Math.max(0, now - this.at)));
      this.at = now;
      StrikeScars.wet.value.set(this.wet, walk.rain ?? 0);
      for (const s of StrikeScars.slams.splice(0)) for (const b of kick({ x: s.x, z: s.z, yaw: 0, speed: 0, r: s.size, under: walk.under(s.x, s.z), end: false, slam: true }, this.wet, this.roll)) this.toss(b, groundAt(s.x, s.z), now, false);
      // a land's water is built with it; soon after a door, then now and again
      if (now >= this.look || now < this.look - 20) {
        this.shallows.survey(this.parent);
        this.look = now + (this.look ? 15 : 2);
      }
      for (const b of bodies) {
        const deep = this.shallows.at(b.x, b.z) - b.y;
        // the river is under three metres; more than that is a tunnel beneath it
        b.wade = deep > 0 && deep < 3 ? deep : 0;
      }
      this.ford(bodies, now, walk.under, groundAt);
      for (const p of this.tracks.step(bodies, now, walk.under, groundAt)) {
        const i = MAX + p.slot;
        this.lay(i, p.x, groundAt(p.x, p.z), p.z, p.yaw, p.wide, p.long, 0.025, groundAt);
        this.kind.setXYZW(i, p.mark + p.seed * 0.99, now, p.lasts, fell);
        this.ends[p.slot] = now + p.lasts;
        this.drowns[p.slot] = fell + soakOf(p.mark);
        at.addUpdateRange(i * 16, 16);
        this.kind.addUpdateRange(i * 4, 4);
      }
      for (const s of this.tracks.slides) for (const b of kick(s, this.wet, this.roll)) this.toss(b, groundAt(s.x, s.z), now, !!s.step);
    }
    let n = 0;
    for (const b of bodies) {
      if (b.far || b.eye || n === MAX) continue;
      this.lay(n++, b.x, b.y, b.z, b.yaw, b.r, b.r * (b.long ?? 1), 0.035, groundAt);
    }
    at.array.fill(0, n * 16, Math.max(n, this.shown) * 16); // whoever has gone takes their shadow along
    at.addUpdateRange(0, Math.max(n, this.shown) * 16);
    this.shown = n;
    let last = PRINTS;
    while (last > 0 && (this.ends[last - 1] <= now || this.drowns[last - 1] <= this.mat.uniforms.uRain.value)) last--;
    let up = SPRAY;
    while (up > 0 && this.lands[up - 1] <= now) up--;
    this.mesh.count = up ? MAX + PRINTS + up : last ? MAX + last : n;
    this.mesh.visible = this.mesh.count > 0;
    at.needsUpdate = true;
    this.kind.needsUpdate = true;
    this.mat.uniforms.uA.value = strength;
  }

  private ford(bodies: readonly Standing[], now: number, under: (x: number, z: number) => Underfoot, groundAt: (x: number, z: number) => number) {
    const marks = this.wading.step(bodies, now, this.wet, under, groundAt);
    if (marks.length || this.wading.bits.length) this.over ??= new Wakes(this.parent, this.mat);
    const over = this.over;
    if (!over) return;
    // on the water's face, or the floor if that is higher
    const face = (x: number, z: number) => Math.max(this.shallows.at(x, z), groundAt(x, z));
    for (const p of marks) if (!p.afloat || this.shallows.at(p.x, p.z) > groundAt(p.x, p.z)) over.lay(p, face(p.x, p.z), now);
    for (const b of this.wading.bits) over.toss(b, face(b.x, b.z), now);
    over.show(now);
  }

  private toss(b: Bit, y: number, now: number, step: boolean) {
    const slot = step ? this.trod++ % STEPPED : STEPPED + (this.thrown++ % SLID);
    const i = MAX + PRINTS + slot;
    this.mesh.instanceMatrix.array.set([b.vx, b.vy, b.vz, 0, b.size, b.grow, 0, 0, 0, 0, 0, 0, b.x, y + b.y, b.z, 1], i * 16);
    this.kind.setXYZW(i, b.mark + b.seed * 0.99, now, b.lasts, b.tint);
    this.lands[slot] = now + b.lasts;
    this.mesh.instanceMatrix.addUpdateRange(i * 16, 16);
    this.kind.addUpdateRange(i * 4, 4);
  }

  /** Lays quad `i` along the slope, unless the ground beside it belongs to another floor. */
  private lay(i: number, x: number, y: number, z: number, yaw: number, wide: number, long: number, lift: number, groundAt: (x: number, z: number) => number) {
    const e = 0.35;
    const lean = (v: number) => (Math.abs(v - y) < 0.5 ? v - y : 0);
    this.n.set(-lean(groundAt(x + e, z)), e, -lean(groundAt(x, z + e))).normalize();
    this.q.setFromUnitVectors(this.up, this.n).multiply(this.turn.setFromAxisAngle(this.up, yaw));
    this.m.compose(this.p.set(x, y + lift, z), this.q, this.s.set(wide, 1, long));
    this.mesh.setMatrixAt(i, this.m);
  }

  dispose() {
    this.over?.dispose();
    StrikeScars.ground = null;
    StrikeScars.slams.length = 0;
    StrikeScars.wet.value.set(0, 0);
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.mesh.dispose();
  }
}
