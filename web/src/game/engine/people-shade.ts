import * as THREE from "three";
import { lowTier } from "./lowTier.ts";
import { BODY } from "./people-cut.ts";
import { greySky } from "./surface.ts";

/**
 * How the people catch the light: skin the light sinks into, wet eyes, hair that ends in strands, and suits whose metal holds
 * up in the shade. All of it is three's own physical material with a few lines added, one program each for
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

/**
 * What lies over something else is drawn as if it were that much nearer (`lift`, in tenths of a millimetre), so the small slips
 * between two layers that bend do not show: no thread of shirt in a joint of plate, no plate through a skirt.
 */
export const NEARER = /* glsl */ `
	vec4 nearer = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - 0.0001 * lift / max( - mvPosition.z, 0.3 ) ), 1.0 );
	gl_Position.z = nearer.z / nearer.w * gl_Position.w;`;
const LIFT = (s: string) => swap(swap(s, "#include <common>", "#include <common>\nattribute float lift;"), "#include <project_vertex>", "#include <project_vertex>" + NEARER);
const KIND_VERTEX = (s: string) => swap(swap(s, "#include <common>", "#include <common>\nattribute vec4 kind;\nvarying vec4 vKind;"), "#include <begin_vertex>", "#include <begin_vertex>\nvKind = kind;");

const SKIN = /* glsl */ `
varying vec4 vKind; // x skin, y eye, zw how far across the eye, 0.5 its middle
void RE_Direct_Skin${LIGHT} {
	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	float nl = dot( geometryNormal, directLight.direction );
	// what sinks in on the lit side comes out a little past the edge of it, red furthest
	const vec3 deep = vec3( 0.2, 0.12, 0.09 );
	vec3 past = max( ( nl + deep ) / ( 1.0 + deep ), vec3( 0.0 ) ) - max( nl, 0.0 );
	reflectedLight.directDiffuse += vKind.x * past * directLight.color * BRDF_Lambert( material.diffuseContribution );
	// a thin oily film over the matt skin
	float nh = saturate( dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) ) );
	reflectedLight.directSpecular += vKind.x * saturate( nl ) * directLight.color * ( 0.05 * pow( nh, 70.0 ) );
}`;

// a quiet iris inside a dark ring, a white that is not paper, and the shade of the upper lid
const EYE = /* glsl */ `#include <color_fragment>
	vec2 across = vKind.zw * 2.0 - 1.0;
	float ring = length( across );
	vec3 eye = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), diffuseColor.b > diffuseColor.r ? 0.5 : 0.0 );
	eye *= 1.0 - 0.8 * smoothstep( 0.32, 0.44, ring ) * ( 1.0 - smoothstep( 0.44, 0.54, ring ) );
	eye *= 0.85 - 0.45 * smoothstep( 0.1, 0.5, across.y );
	diffuseColor.rgb = mix( diffuseColor.rgb, eye, vKind.y );
	// the painters' reddest reds, round the eyes above all, look sore in warm light
	vec3 calm = diffuseColor.rgb * max( vec3( 1.0 ), 0.37 * sampledDiffuseColor.r / max( sampledDiffuseColor.ggg, vec3( 0.01 ) ) );
	diffuseColor.gb = mix( diffuseColor.gb, calm.gb, 0.75 * vKind.x );
`;
// the bit of sky or window every wet eye mirrors, high on one side, as bright as the light about
const GLINT = /* glsl */ `
	vec3 glint = ( 1.0 - smoothstep( 0.05, 0.12, distance( across, vec2( -0.16, 0.1 ) ) ) ) * ( 0.05 + 1.3 * ( irradiance + iblIrradiance ) );
	#include <lights_fragment_end>
	reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, 0.35 * reflectedLight.indirectSpecular + glint, vKind.y );
`;

const HAIR = /* glsl */ `
varying vec4 vKind; // x loose edge, y lower lash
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
  shader.vertexShader = LIFT(KIND_VERTEX(shader.vertexShader));
  let f = swap(shader.fragmentShader, "#include <lights_physical_pars_fragment>", "#include <lights_physical_pars_fragment>" + SKIN);
  f = swap(f, "#include <color_fragment>", EYE);
  f = swap(f, "#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nroughnessFactor = max( roughnessFactor, 0.3 * vKind.y );");
  f = swap(f, "#include <lights_fragment_end>", GLINT);
  shader.fragmentShader = onePicture(m, lit(f, "RE_Direct_Skin", low));
}

/** Plate and mail are metal or not, with nothing between; a little of their own colour stays where there is nothing to mirror. Cloth and leather are matt. */
function suit(m: THREE.MeshStandardMaterial, shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = LIFT(shader.vertexShader);
  let f = swap(shader.fragmentShader, "#include <metalnessmap_fragment>", /* glsl */ `#include <metalnessmap_fragment>
	float plate = smoothstep( 0.35, 0.75, metalnessFactor );
	roughnessFactor = mix( max( roughnessFactor, 0.68 ), clamp( roughnessFactor, 0.3, 0.7 ), plate );
	// silver short of chalk and white wool short of a lamp in the sun; blackened steel and bronze a little brighter than the weak sky would show them
	float pale = smoothstep( 0.2, 0.7, diffuseColor.g );
	diffuseColor.rgb *= 1.0 - mix( 0.42, 0.25, plate ) * pale;
	metalnessFactor = 0.85 * plate;`);
  f = swap(f, "#include <lights_fragment_maps>", "#include <lights_fragment_maps>" + greySky("plate"));
  const sun = "#if ( NUM_DIR_LIGHTS > 0 )";
  f = swap(f, "#include <lights_fragment_begin>", swap(V.lights_fragment_begin, sun, "vec3 lamps = reflectedLight.directSpecular;\n" + sun));
  // a lamp at arm's length shines on plate as a bright spot, not as a second lamp that drowns the chest in its glow
  shader.fragmentShader = onePicture(m, swap(f, "#include <lights_fragment_end>", /* glsl */ `#include <lights_fragment_end>
	reflectedLight.indirectSpecular *= 1.0 + 0.5 * plate * ( 1.0 - pale );
	#ifdef USE_ENVMAP
		// the picture of the sky has the sun in it: given once more in full, it lies on polished plate like milk
		reflectedLight.directSpecular = mix( reflectedLight.directSpecular, lamps + 0.2 * ( reflectedLight.directSpecular - lamps ), plate );
	#endif
	vec3 spot = reflectedLight.directSpecular;
	float glare = plate * max( max( spot.r, max( spot.g, spot.b ) ) - 1.0, 0.0 );
	reflectedLight.directSpecular *= ( 1.0 + glare / ( 1.0 + 0.5 * glare ) ) / ( 1.0 + glare );`));
}

function hair(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = LIFT(KIND_VERTEX(shader.vertexShader));
  let f = swap(shader.fragmentShader, "#include <lights_physical_pars_fragment>", "#include <lights_physical_pars_fragment>" + HAIR);
  f = swap(f, "#include <alphatest_fragment>", /* glsl */ `
	float strand = sampledDiffuseColor.g;
	// a loose edge of a sheet ends in strands; the lower lashes are few, fine and pale
	diffuseColor.a = min( diffuseColor.a - 0.25 * vKind.y, 1.0 - vKind.x + ( strand - 0.22 ) * 0.9 );
	diffuseColor.rgb *= 1.0 + 3.0 * vKind.y;
	#include <alphatest_fragment>`);
  f = swap(f, "#include <lights_physical_fragment>", /* glsl */ `#include <lights_physical_fragment>
	vec3 up = viewMatrix[ 1 ].xyz;
	hairAlong = normalize( up - normal * dot( up, normal ) + normal * ( strand - 0.22 ) * 0.5 + 1e-4 );`);
  // the sky's reflection turns dark hair grey and blue
  f = swap(f, "#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 0.35;");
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
  if (kind === "suit") return adopt(m, "suit", suit);
  // Cut, never mixed with what is behind it: whatever order it is drawn in, a gap shows the hair or the head under it. Where the
  // picture has several samples to a point, the cut is as smooth as any other edge; Low has one, and a plain cut. The blending
  // only keeps the canvas opaque, which a half-covered point would otherwise turn see-through.
  if (!lowTier()) {
    m.alphaToCoverage = true;
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor;
    m.blendDst = THREE.ZeroFactor;
    m.blendSrcAlpha = THREE.OneFactor;
    m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  }
  return adopt(m, "hair", (_, shader) => hair(shader));
}

/** What each point is made of, for the shaders above. `loose`: the points on a loose edge of the hair. */
export function kinds(position: Int16Array, section: Uint8Array, loose?: Uint8Array) {
  const n = section.length, out = new Uint8Array(n * 4), skin = new Set<number>([BODY.face, BODY.scalp, BODY.forearm, BODY.hand, BODY.neck]);
  // the box round all lashes, and round each eye
  const box = (on: (i: number) => boolean) => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) if (on(i)) for (let c = 0; c < 2; c++) { b[c] = Math.min(b[c], position[i * 4 + c]); b[c + 2] = Math.max(b[c + 2], position[i * 4 + c]); }
    return b;
  };
  const lashes = box((i) => section[i] === BODY.lashes), eyes = [1, -1].map((side) => box((i) => section[i] === BODY.eyes && position[i * 4] * side > 0));
  for (let i = 0; i < n; i++) {
    const s = section[i], x = position[i * 4], y = position[i * 4 + 1];
    if (loose) {
      out[i * 4] = loose[i] * 255;
      out[i * 4 + 1] = s === BODY.lashes && y < (lashes[1] + lashes[3]) / 2 ? 255 : 0;
    } else if (skin.has(s)) out[i * 4] = 255;
    else if (s === BODY.eyes) {
      const [l, b, r, t] = eyes[x > 0 ? 0 : 1];
      out.set([0, 255, (255 * (x - l)) / (r - l), (255 * (y - (b + t - r + l) / 2)) / (r - l)].map(Math.round), i * 4);
    }
  }
  return new THREE.BufferAttribute(out, 4, true);
}

/** Marks the points where a sheet of hair hangs free: its open edges below the eyes that end downward. Elsewhere the edge lies on a brow, a parting or another sheet, and is left as it was cut. */
export function looseEdges(position: Int16Array, index: ArrayLike<number>, section: Uint8Array) {
  const n = section.length, weld = new Uint32Array(n), first = new Map<string, number>(), open = new Map<number, number>();
  let eyes = 0, lashes = 0;
  for (let i = 0; i < n; i++) {
    const k = position[i * 4] + "," + position[i * 4 + 1] + "," + position[i * 4 + 2], at = first.get(k);
    weld[i] = at ?? i;
    if (at === undefined) first.set(k, i);
    if (section[i] === BODY.lashes) { eyes += position[i * 4 + 1]; lashes++; }
  }
  // an edge of one triangle only is open; kept with it, the triangle's third point
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = weld[index[t + e]], b = weld[index[t + ((e + 1) % 3)]], k = Math.min(a, b) * 65536 + Math.max(a, b);
    open.set(k, open.has(k) ? -1 : weld[index[t + ((e + 2) % 3)]]);
  }
  const edge = new Uint8Array(n), p = (i: number, c: number) => position[i * 4 + c];
  for (const [k, c] of open) {
    if (c < 0) continue;
    const a = Math.floor(k / 65536), b = k % 65536, d = [0, 1, 2].map((x) => (p(a, x) + p(b, x)) / 2 - p(c, x));
    if (section[a] === BODY.hair && Math.max(p(a, 1), p(b, 1)) * lashes < eyes && d[1] < -0.7 * Math.hypot(...d)) edge[a] = edge[b] = 1;
  }
  return Uint8Array.from(weld, (w) => edge[w]);
}
