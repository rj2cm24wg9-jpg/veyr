import { AdditiveBlending, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Vector3 } from "three";
import { tag } from "../engine/tag.ts";

/**
 * Light you can see, painted rather than computed: shafts through the air, pools on the ground, glows and drifting dust,
 * all in one instanced draw. It needs no post pass, so Low has the same shafts as High. It lights nothing by itself: what
 * stands in it is lit by the game's own lamps. Used by the toll-bell (toll-light.ts) and the Royal Kennels (kennel-light.ts).
 */
const SEEN = 120;
export const SHAFT = 0, HALO = 1, POOL = 2, MOTE = 3, LAMP = 4;

const VERT = /* glsl */ `
attribute vec4 a; attribute vec4 b; attribute vec4 kind;
uniform float uTime; uniform float uI; uniform float uScale;
varying vec2 vP; varying vec2 vS; varying float vKind; varying float vPow; varying vec3 vRgb; varying vec3 vEye; varying float vCold;
void main() {
  vP = position.xy; vKind = kind.x; vS = vec2(0.0); vRgb = b.rgb; vEye = vec3(9.0); vCold = kind.x < 0.5 ? kind.w : b.z;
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
  vEye = mv.xyz;
  // the air takes it with distance
  vPow *= exp(-d * 0.013) * smoothstep(${SEEN}.0, ${SEEN - 25}.0, d);
  vPow *= kind.x < 0.5 ? mix(0.52, 0.5, uNight) : kind.x < 1.5 ? mix(0.95, 0.9, uNight) : kind.x < 2.5 ? mix(0.26, 0.32, uNight) : mix(0.7, 1.0, uNight);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
varying vec2 vP; varying vec2 vS; varying float vKind; varying float vPow; varying vec3 vRgb; varying vec3 vEye; varying float vCold;
void main() {
  float f; vec3 rgb = vec3(1.0, 0.4, 0.1); // deep: laid over a sunlit field, a paler amber turns to milk
  if (vKind < 0.5) {
    float across = vP.x / vP.y, x = abs(across);
    // two soft strokes laid over each other, a little off, as a brush would leave them
    float core = exp(-x * x * 7.0) * 0.5, wash = (1.0 - x) * (1.0 - x) * 0.6;
    float grain = 0.8 + 0.2 * sin(across * 5.0 + vS.y * 9.0) * sin(vS.x * 6.0 + vS.y * 5.0);
    f = (core + wash) * grain * (1.0 - x * x) * smoothstep(0.0, 0.06, vS.x) * pow(1.0 - vS.x, 1.35) * 1.25;
    rgb = mix(mix(vec3(1.0, 0.5, 0.15), vec3(1.0, 0.34, 0.07), vS.x), mix(vec3(0.62, 0.72, 1.0), vec3(0.42, 0.44, 0.86), vS.x), vCold);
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
    rgb = vKind > 2.5 ? mix(vec3(1.0, 0.8, 0.5), vec3(0.8, 0.86, 1.0), vCold) : mix(rgb, vec3(0.42, 0.48, 0.86), vCold);
  }
  // no veil is drawn over a player who walks through it; light on the ground is not a veil
  if (vKind < 1.5 || vKind > 2.5) f *= smoothstep(0.8, 3.5, length(vEye));
  gl_FragColor = vec4(rgb * f * vPow, 1.0);
  #include <colorspace_fragment>
}`;

/** Collects light, then makes it one mesh. `cold` is 0 for fire and 1 for sky. */
export class LightPaint {
  private a: number[] = [];
  private b: number[] = [];
  private kind: number[] = [];
  readonly uniforms: Record<string, { value: number }> = { uTime: { value: 0 }, uI: { value: 0.15 }, uScale: { value: 400 } };
  private r: () => number;
  constructor(r: () => number) {
    this.r = r;
  }

  private add(p: Vector3, size: number, b: readonly [number, number, number, number], what: number, power: number, w = 0) {
    this.a.push(p.x, p.y, p.z, size);
    this.b.push(...b);
    this.kind.push(what, power, this.r(), w);
  }
  /** a ribbon through the air, `narrow` half-wide where it starts and `wide` where it lands */
  shaft(from: Vector3, to: Vector3, narrow: number, wide: number, power: number, cold = 0) {
    this.add(from, narrow, [to.x, to.y, to.z, wide], SHAFT, power, cold);
  }
  /** light on the ground, on a slope of (sx, sz), drawn out along the angle `way` */
  pool(at: Vector3, size: number, power: number, way = 0, sx = 0, sz = 0, cold = 0) {
    this.add(at, size, [sx, sz, cold, 0], POOL, power, way);
  }
  /** a round glow, `back` metres behind its own place as the eye sees it (negative: in front) */
  halo(at: Vector3, size: number, power: number, back = 0, cold = 0) {
    this.add(at, size, [back, 0, cold, 0], HALO, power);
  }
  mote(at: Vector3, size: number, power: number, cold = 0) {
    this.add(at, size, [0, 0, cold, 0], MOTE, power);
  }
  /** a lamp's halo, exactly as the game's own points draw it (engine/particles.ts buildGlows) */
  lamp(at: Vector3, size: number, rgb: Vector3) {
    this.add(at, size, [rgb.x, rgb.y, rgb.z, 0], LAMP, 1);
  }

  mesh(name: string) {
    const geo = new InstancedBufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const mat = new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    const mesh = tag(new Mesh(geo, mat), "fx");
    mesh.name = name;
    mesh.renderOrder = 6;
    return mesh;
  }
  /** puts what has been collected into the mesh */
  fill(geo: InstancedBufferGeometry) {
    for (const [name, list] of [["a", this.a], ["b", this.b], ["kind", this.kind]] as const) geo.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list), 4));
    geo.instanceCount = this.kind.length / 4;
  }
}
