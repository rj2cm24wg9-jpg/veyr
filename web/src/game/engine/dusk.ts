import * as THREE from "three";
import { StrikeScars } from "./scars.ts";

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

export type Standing = { x: number; y: number; z: number; yaw: number; r: number; long?: number };

/** Most bodies grounded at once; the nearest come first from the caller. */
const MAX = 40;

/**
 * The soft dark under everything that stands. Low has no shadows at all, so bodies floated; this is one instanced quad
 * for the whole scene (one draw call, two triangles a body), and under real shadows it is only a hint.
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

  constructor(parent: THREE.Object3D) {
    const g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0.6 } },
      vertexShader: /* glsl */ `
        varying vec2 vP; varying float vFar;
        void main() {
          vP = position.xz;
          vec4 v = viewMatrix * instanceMatrix * vec4( position, 1.0 );
          vFar = 1.0 - smoothstep( 22.0, 34.0, -v.z );
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uA; varying vec2 vP; varying float vFar;
        void main() {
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
    this.mesh = new THREE.InstancedMesh(g, this.mat, MAX);
    this.mesh.name = "contact-shadows";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    parent.add(this.mesh);
  }

  update(bodies: readonly Standing[], groundAt: (x: number, z: number) => number, strength: number) {
    StrikeScars.ground = groundAt;
    const n = Math.min(MAX, bodies.length);
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      // lie along the slope, unless the ground beside the body belongs to another floor
      const e = 0.35;
      const lean = (v: number) => (Math.abs(v - b.y) < 0.5 ? v - b.y : 0);
      this.n.set(-lean(groundAt(b.x + e, b.z)), e, -lean(groundAt(b.x, b.z + e))).normalize();
      this.q.setFromUnitVectors(this.up, this.n).multiply(this.turn.setFromAxisAngle(this.up, b.yaw));
      this.m.compose(this.p.set(b.x, b.y + 0.035, b.z), this.q, this.s.set(b.r, 1, b.r * (b.long ?? 1)));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mat.uniforms.uA.value = strength;
  }

  dispose() {
    StrikeScars.ground = null;
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.mesh.dispose();
  }
}
