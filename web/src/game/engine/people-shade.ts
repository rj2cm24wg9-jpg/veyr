import * as THREE from "three";
import { lowTier } from "./lowTier.ts";
import { BODY } from "./people-cut.ts";

/**
 * How the people catch the light: skin the light sinks into, wet eyes, hair that thins out to nothing at its edges, and suits
 * whose metal holds up in the shade. All of it is three's own physical material with a few lines added, one program each for
 * bodies, hair and suits, so nothing more is drawn than before.
 *
 * What a point is made of travels in the attribute `kind`. Without it a point is plain cloth, or hair with no loose edge.
 */
const V = THREE.ShaderChunk;
/** Replace a known line of a three shader, and say so if a three upgrade has moved it. */
function swap(text: string, find: string, to: string) {
  if (!text.includes(find)) throw new Error(`people-shade: three's shader no longer contains "${find}"`);
  return text.replace(find, () => to);
}
const LIGHT = "( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight )";

/** `main` with every light going through `by` in place of three's own function; on Low, `sunOnly` leaves the lamps and fires as they are. */
function lit(main: string, by: string, sunOnly: boolean) {
  const loop = V.lights_fragment_begin, at = sunOnly ? loop.indexOf("#if ( NUM_DIR_LIGHTS > 0 )") : 0;
  return swap(main, "#include <lights_fragment_begin>", loop.slice(0, at) + loop.slice(at).replaceAll("RE_Direct( directLight", by + "( directLight"));
}

/** The files keep shine, metal and shade in one picture; three would read it three times. */
function onePicture(m: THREE.MeshStandardMaterial, main: string) {
  if (!m.roughnessMap || m.metalnessMap !== m.roughnessMap || m.aoMap !== m.roughnessMap) return main;
  main = swap(main, "#include <roughnessmap_fragment>", "vec3 orm = texture2D( roughnessMap, vRoughnessMapUv ).rgb;\nfloat roughnessFactor = roughness * orm.g;");
  main = swap(main, "#include <metalnessmap_fragment>", "float metalnessFactor = metalness * orm.b;");
  return swap(main, "#include <aomap_fragment>", swap(V.aomap_fragment, "texture2D( aoMap, vAoMapUv ).r", "orm.r"));
}

const KIND_VERTEX = (s: string) => swap(swap(s, "#include <common>", "#include <common>\nattribute vec4 kind;\nvarying vec2 vKind;"), "#include <begin_vertex>", "#include <begin_vertex>\nvKind = kind.xy;");

const SKIN = /* glsl */ `
varying vec2 vKind; // x skin, y eye
void RE_Direct_Skin${LIGHT} {
	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	float nl = dot( geometryNormal, directLight.direction );
	// what sinks in on the lit side comes out a little past the edge of it, red furthest
	const vec3 deep = vec3( 0.36, 0.15, 0.09 );
	vec3 past = max( ( nl + deep ) / ( 1.0 + deep ), vec3( 0.0 ) ) - max( nl, 0.0 );
	reflectedLight.directDiffuse += vKind.x * past * directLight.color * BRDF_Lambert( material.diffuseContribution );
	// a thin oily film over the matt skin
	float nh = saturate( dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) ) );
	reflectedLight.directSpecular += vKind.x * saturate( nl ) * directLight.color * ( 0.05 * pow( nh, 70.0 ) );
}`;

const HAIR = /* glsl */ `
varying vec2 vKind; // x loose edge, y hair of the head
vec3 hairAlong;
void RE_Direct_Hair${LIGHT} {
	float nl = dot( geometryNormal, directLight.direction );
	// a mass of threads has no hard edge to its shade
	reflectedLight.directDiffuse += saturate( ( nl + 0.25 ) / 1.25 ) * directLight.color * BRDF_Lambert( material.diffuseContribution );
	// threads shine in a band across them, not in a spot
	float th = dot( hairAlong, normalize( directLight.direction + geometryViewDir ) );
	float band = pow( max( 1.0 - th * th, 0.0 ), 30.0 ) * saturate( nl * 2.0 + 0.3 );
	reflectedLight.directSpecular += directLight.color * band * 0.10 * ( 0.04 + material.diffuseContribution );
}`;

function person(m: THREE.MeshStandardMaterial, shader: THREE.WebGLProgramParametersWithUniforms, low: boolean) {
  shader.vertexShader = KIND_VERTEX(shader.vertexShader);
  let f = swap(shader.fragmentShader, "#include <lights_physical_pars_fragment>", "#include <lights_physical_pars_fragment>" + SKIN);
  f = onePicture(m, lit(f, "RE_Direct_Skin", low));
  shader.fragmentShader = f;
}

function hair(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = KIND_VERTEX(shader.vertexShader);
  let f = swap(shader.fragmentShader, "#include <lights_physical_pars_fragment>", "#include <lights_physical_pars_fragment>" + HAIR);
  f = swap(f, "#include <alphatest_fragment>", /* glsl */ `
	float strand = sampledDiffuseColor.g;
	// hair thins out, thread by thread, at a loose edge and where the head turns away
	float facing = abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) );
	diffuseColor.a *= smoothstep( 0.05, 0.6, min( 1.0 - vKind.x, mix( 1.0, facing * 2.4, vKind.y ) ) + ( strand - 0.22 ) * 0.7 );
	#include <alphatest_fragment>`);
  f = swap(f, "#include <lights_physical_fragment>", /* glsl */ `#include <lights_physical_fragment>
	vec3 up = viewMatrix[ 1 ].xyz;
	hairAlong = normalize( up - normal * dot( up, normal ) + normal * ( strand - 0.22 ) * 0.5 + 1e-4 );`);
  shader.fragmentShader = lit(f, "RE_Direct_Hair", false);
}

/** Give a material these lines, and its clones too (the first-person hands draw clones). */
function adopt(m: THREE.MeshStandardMaterial, name: string, add: (m: THREE.MeshStandardMaterial, shader: THREE.WebGLProgramParametersWithUniforms, low: boolean) => void) {
  const clone = m.clone;
  m.clone = function () { return adopt(clone.call(m) as THREE.MeshStandardMaterial, name, add) as never; };
  m.onBeforeCompile = (shader) => add(m, shader, lowTier());
  m.customProgramCacheKey = () => name + (lowTier() ? "-low" : "");
  return m;
}

export type Kind = "body" | "hair" | "suit";
/** Take over a material as it comes from its file. */
export function shaded(m: THREE.MeshStandardMaterial, kind: Kind) {
  if (kind === "body") return adopt(m, "person", person);
  if (kind === "suit") return adopt(m, "suit", (mat, shader) => { shader.fragmentShader = onePicture(mat, shader.fragmentShader); });
  // Mixed with what is behind it, so its edges are as soft as the picture's on every setting, yet still a solid thing to three:
  // it writes depth, and the passes after it see it. The canvas must stay opaque, so its own alpha is kept.
  m.blending = THREE.CustomBlending;
  m.blendSrc = THREE.SrcAlphaFactor;
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.alphaTest = 0.12;
  return adopt(m, "hair", (_, shader) => hair(shader));
}

/** What each point is made of, for the shaders above. `loose`: the points on a loose edge of the hair. */
export function kinds(section: Uint8Array, loose?: Uint8Array) {
  const out = new Uint8Array(section.length * 4), skin = new Set<number>([BODY.face, BODY.scalp, BODY.forearm, BODY.hand, BODY.neck]);
  section.forEach((s, i) => {
    out[i * 4] = loose ? loose[i] * 255 : skin.has(s) ? 255 : 0;
    out[i * 4 + 1] = s === BODY.eyes || s === BODY.hair ? 255 : 0;
  });
  return new THREE.BufferAttribute(out, 4, true);
}

/** Marks the points on the open edge of every sheet of hair. Single locks are all edge, and are left whole. */
export function looseEdges(position: Int16Array, index: ArrayLike<number>, section: Uint8Array) {
  const n = section.length, weld = new Uint32Array(n), first = new Map<string, number>(), seen = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const k = position[i * 4] + "," + position[i * 4 + 1] + "," + position[i * 4 + 2], at = first.get(k);
    weld[i] = at ?? i;
    if (at === undefined) first.set(k, i);
  }
  const root = Uint32Array.from(weld), find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = weld[index[t + e]], b = weld[index[t + ((e + 1) % 3)]], k = Math.min(a, b) * 65536 + Math.max(a, b);
    seen.set(k, (seen.get(k) ?? 0) + 1);
    root[find(a)] = find(b);
  }
  const edge = new Uint8Array(n), all = new Map<number, number>(), open = new Map<number, number>();
  for (const [k, times] of seen) if (times === 1) edge[Math.floor(k / 65536)] = edge[k % 65536] = 1;
  for (const i of first.values()) { const r = find(i); all.set(r, (all.get(r) ?? 0) + 1); if (edge[i]) open.set(r, (open.get(r) ?? 0) + 1); }
  return Uint8Array.from(weld, (w, i) => (section[i] === BODY.hair && edge[w] && open.get(find(w))! < 0.6 * all.get(find(w))! ? 1 : 0));
}

/** Triangles from the inside of the head outward, in shells, so that a soft edge lies over the hair under it. */
export function outward(position: Int16Array, index: ArrayLike<number>, centre: [number, number, number], shell: number) {
  const far = new Uint16Array(index.length / 3);
  for (let t = 0; t < far.length; t++) {
    let x = 0, y = 0, z = 0;
    for (let e = 0; e < 3; e++) { const i = index[t * 3 + e] * 4; x += position[i] / 3; y += position[i + 1] / 3; z += position[i + 2] / 3; }
    far[t] = Math.hypot(x - centre[0], Math.max(0, y - centre[1]), z - centre[2]) / shell;
  }
  const order = Array.from(far, (_, t) => t).sort((a, b) => far[a] - far[b] || a - b);
  return Uint32Array.from({ length: index.length }, (_, i) => index[order[Math.floor(i / 3)] * 3 + (i % 3)]);
}
