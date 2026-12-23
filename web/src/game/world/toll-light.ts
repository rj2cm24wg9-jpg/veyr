import {
  AdditiveBlending, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, DoubleSide, Mesh, ShaderMaterial, Vector3,
  type BufferAttribute, type BufferGeometry, type Object3D, type Points,
} from "three";
import { rng } from "../engine/noise.ts";
import { tag } from "../engine/tag.ts";
import { unpackMarket } from "./hearthfen-market.ts";
import { TOLL_BELL_MESH } from "./toll-bell-meshes.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

/**
 * The toll-bell on the Kingsroad, at the mouth of the bricked-up customs yard (campaign chapter 4). Coals burn under the
 * bell in an open chamber, and their light falls out between its posts: across the road, and back towards the yard.
 *
 * It is only a place and its light. Nothing here can be pressed, nothing is saved or sent, and it does not ring.
 *
 * Draws: none added. The bell-house joins the zone's own flat-coloured mesh and the coals its ember mesh, and the light
 * shares one instanced mesh with the zone's lamp halos, which it takes over from the game's own halo points (as
 * hearthfen-lanterns.ts does in the village). No post pass is needed, so Low has the same shafts as High.
 */
const HEART = 2.98, SEEN = 120;
const SHAFT = 0, HALO = 1, POOL = 2, MOTE = 3, LAMP = 4;

/** Where it stands in the Kingdom, and which way its pay window faces. */
export const TOLL_SPOT = { x: -102.5, z: 5.7, rot: Math.PI + 0.45 } as const;

/** Where each shaft lands, in the bell-house's own directions (+z the road, +x the yard), and how wide it has grown. */
export const SHAFTS: readonly (readonly [x: number, z: number, wide: number, power: number])[] = [
  [-2.7, 5.2, 1.7, 0.7], [0.4, 6.4, 2.3, 1], [3.2, 4.8, 1.6, 0.8],
  [5.2, 1.8, 1.9, 0.6], [5.0, -1.9, 1.6, 0.45],
  [-5.0, 0.7, 1.8, 0.55], [0.6, -4.8, 1.7, 0.5],
];

const VERT = /* glsl */ `
attribute vec4 a; attribute vec4 b; attribute vec4 kind;
uniform float uTime; uniform float uI; uniform float uScale;
varying vec2 vP; varying vec2 vS; varying float vKind; varying float vPow; varying vec3 vRgb;
void main() {
  vP = position.xy; vKind = kind.x; vS = vec2(0.0); vRgb = b.rgb;
  if (kind.x > 3.5) { // a lamp's halo, just as engine/particles.ts draws it
    vPow = uI * (0.88 + 0.12 * sin(uTime * 9.0 + a.x * 3.1 + a.z * 1.7));
    vec4 lamp = viewMatrix * vec4(a.xyz, 1.0);
    lamp.xy += position.xy * 0.5 * min(a.w, 300.0 * max(0.1, -lamp.z) / uScale);
    gl_Position = projectionMatrix * lamp;
    return;
  }
  float uNight = clamp((uI - 0.15) / 1.1, 0.0, 1.0);
  float seed = kind.z * 6.283;
  // coals, not a candle: they breathe slowly and hardly flicker
  float breath = 0.9 + 0.08 * sin(uTime * 1.1 + seed) + 0.03 * sin(uTime * 7.3 + seed * 3.0);
  vPow = kind.y * breath;
  vec3 at = a.xyz; vec4 mv;
  if (kind.x < 0.5) { // a shaft: a ribbon from a to b, turned to face the eye
    vec3 to = b.xyz; to.x += sin(uTime * 0.31 + seed) * 0.16; to.z += cos(uTime * 0.27 + seed) * 0.16;
    vec3 A = (viewMatrix * vec4(at, 1.0)).xyz, B = (viewMatrix * vec4(to, 1.0)).xyz;
    float s = position.y * 0.5 + 0.5;
    vec3 p = mix(A, B, s), axis = B - A;
    vec3 side = cross(normalize(axis), normalize(p));
    float face = length(side);                 // looked at end on, a ribbon is a smear: let it go
    vPow *= smoothstep(0.12, 0.5, face);
    // across is worked out per pixel from these two: a ribbon that widens is two triangles, and would bend its bright middle
    float wide = mix(a.w, b.w, s); vP = vec2(position.x * wide, wide);
    mv = vec4(p + side / max(face, 1e-3) * vP.x, 1.0);
    vS = vec2(s, seed);
  } else if (kind.x > 1.5 && kind.x < 2.5) {  // a pool, laid along the slope
    // drawn out the way its shaft falls, so that the two read as one stroke
    vec2 way = vec2(cos(kind.w), sin(kind.w)), q = way * position.x * 1.5 + vec2(-way.y, way.x) * position.y * 0.85;
    at += vec3(q.x, q.x * b.x + q.y * b.y, q.y) * a.w;
    mv = viewMatrix * vec4(at, 1.0);
  } else {
    if (kind.x > 2.5) { // dust, drifting up a shaft and round
      float t = uTime * (0.10 + 0.08 * kind.z) + seed;
      at += vec3(sin(t * 2.1) * 0.5, sin(t * 1.3 + seed) * 0.6, cos(t * 1.7) * 0.5);
      vPow *= 0.5 + 0.5 * sin(uTime * 0.9 + seed * 5.0);
    }
    mv = viewMatrix * vec4(at, 1.0);
    mv.xy += position.xy * a.w;
    // one glow stands behind the bell, so that bell and posts are dark against it; a fainter one spills in front
    if (kind.x < 1.5) mv.xyz *= 1.0 + b.x / max(2.0, length(mv.xyz));
  }
  float d = length(mv.xyz);
  // the air takes it with distance, and no veil is drawn over a player who walks through it
  vPow *= exp(-d * 0.013) * smoothstep(${SEEN}.0, ${SEEN - 25}.0, d);
  if (kind.x < 0.5 || kind.x > 2.5 || (kind.x < 1.5 && b.x < 0.0)) vPow *= smoothstep(0.8, 3.5, d);
  vPow *= kind.x < 0.5 ? mix(0.52, 0.5, uNight) : kind.x < 1.5 ? mix(0.95, 0.9, uNight) : kind.x < 2.5 ? mix(0.26, 0.32, uNight) : mix(0.7, 1.0, uNight);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
varying vec2 vP; varying vec2 vS; varying float vKind; varying float vPow; varying vec3 vRgb;
void main() {
  float f; vec3 rgb = vec3(1.0, 0.4, 0.1); // deep: laid over a sunlit field, a paler amber turns to milk
  if (vKind < 0.5) {
    float across = vP.x / vP.y, x = abs(across);
    // two soft strokes laid over each other, a little off, as a brush would leave them
    float core = exp(-x * x * 7.0) * 0.5, wash = (1.0 - x) * (1.0 - x) * 0.6;
    float grain = 0.8 + 0.2 * sin(across * 5.0 + vS.y * 9.0) * sin(vS.x * 6.0 + vS.y * 5.0);
    f = (core + wash) * grain * (1.0 - x * x) * smoothstep(0.0, 0.06, vS.x) * pow(1.0 - vS.x, 1.35) * 1.25;
    rgb = mix(vec3(1.0, 0.5, 0.15), vec3(1.0, 0.34, 0.07), vS.x);
  } else {
    float r = dot(vP, vP);
    if (r > 1.0) discard;
    if (vKind > 3.5) {
      float alpha = exp(-r * 4.0) * 0.9;
      gl_FragColor = vec4(vRgb * vPow * alpha, alpha);
      #include <colorspace_fragment>
      return;
    }
    f = vKind < 1.5 ? exp(-r * 5.0) * (1.0 - r) : vKind < 2.5 ? (1.0 - r) * (1.0 - r) : exp(-r * 4.0) * (1.0 - r);
    if (vKind > 2.5) rgb = vec3(1.0, 0.8, 0.5);
  }
  gl_FragColor = vec4(rgb * f * vPow, 1.0);
  #include <colorspace_fragment>
}`;

/** The zone's own lamp halos (engine/particles.ts buildGlows). */
type Halos = Points<BufferGeometry, ShaderMaterial>;
const isHalos = (o: Object3D): o is Halos => (o as Halos).isPoints && !!(o as Halos).geometry.getAttribute("gsize");

export function buildTollLight(put: typeof Put, ctx: Ctx, f: Frame, root: Object3D) {
  put(ctx, "flat", unpackMarket(TOLL_BELL_MESH), f, 0, 0, 0);
  const r = rng(417);
  for (let k = 0; k < 14; k++) {
    const q = r() * Math.PI * 2, out = Math.sqrt(r()) * 0.36, s = 0.06 + r() * 0.05;
    put(ctx, "ember", new IcosahedronGeometry(s, 0), f, Math.cos(q) * out, 2.72 + r() * 0.07, Math.sin(q) * out, 0, q, 0, 0xffffff, false);
  }
  ctx.col.circle(f.x, f.z, 1.45);
  // the light it throws on the ground and on people is one of the game's own lamps, at night
  ctx.lamps.push(f.at(0, HEART, 1.6));

  const a: number[] = [], b: number[] = [], kind: number[] = [];
  const add = (p: Vector3, size: number, to: Vector3, wide: number, what: number, power: number, way = 0) => {
    a.push(p.x, p.y, p.z, size); b.push(to.x, to.y, to.z, wide); kind.push(what, power, r(), way);
  };
  const none = new Vector3();
  for (const [x, z, wide, power] of SHAFTS) {
    const far = Math.hypot(x, z), from = f.at((x / far) * 0.5, HEART + 0.2, (z / far) * 0.5), to = f.at(x, 0, z);
    to.y = ctx.h(to.x, to.z) - 0.1;
    add(from, 0.3, to, wide, SHAFT, power);
    const slope = (dx: number, dz: number) => (ctx.h(to.x + dx, to.z + dz) - ctx.h(to.x - dx, to.z - dz)) / (2 * (dx + dz));
    const lit = to.clone().lerp(from, 0.16);
    lit.y = ctx.h(lit.x, lit.z) + 0.07;
    add(lit, wide * 1.25, new Vector3(slope(1, 0), slope(0, 1), 0), 0, POOL, power, Math.atan2(to.z - from.z, to.x - from.x));
    for (let k = 0; k < 3; k++) add(from.clone().lerp(to, 0.25 + r() * 0.5), 0.028 + r() * 0.02, none, 0, MOTE, power);
  }
  add(f.at(0, HEART + 0.25, 0), 1.5, new Vector3(0.7, 0, 0), 0, HALO, 1);
  add(f.at(0, HEART, 0), 2.6, new Vector3(-1, 0, 0), 0, HALO, 0.16);

  const geo = new InstancedBufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const fill = () => {
    for (const [name, list] of [["a", a], ["b", b], ["kind", kind]] as const) geo.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list), 4));
    geo.instanceCount = kind.length / 4;
  };
  const uniforms: Record<string, { value: number }> = { uTime: { value: 0 }, uI: { value: 0.15 }, uScale: { value: 400 } };
  const mat = new ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  const mesh = tag(new Mesh(geo, mat), "fx");
  mesh.name = "toll-light";
  mesh.renderOrder = 6;
  mesh.frustumCulled = false; // the lamps are all over the zone, and their points were never culled either
  mesh.visible = false;       // until it has the lamps, so there is never a second draw
  root.add(mesh);

  return {
    mesh,
    /** Cheap to call every frame. The game adds the halos after the zone is built, so they are taken over here. */
    update(t: number) {
      uniforms.uTime.value = t;
      if (mesh.visible) return;
      const halos = root.children.find(isHalos);
      if (!halos) return;
      const { position, gcolor, gsize } = halos.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        add(new Vector3().fromBufferAttribute(position as BufferAttribute, i), gsize.getX(i), new Vector3().fromBufferAttribute(gcolor as BufferAttribute, i), 0, LAMP, 1);
      }
      fill();
      for (const k of ["uI", "uScale"]) mat.uniforms[k] = halos.material.uniforms[k];
      halos.visible = false;
      mesh.visible = true;
    },
  };
}
