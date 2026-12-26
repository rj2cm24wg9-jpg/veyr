/**
 * What comes out of the sky: rain and snow that fill the air round the camera, the splashes where rain lands, the drips
 * from the eaves, and the grey curtains and shelf cloud of a front seen from afar. Every drop is moved by the graphics
 * card: the processor writes a handful of numbers a frame, however hard it rains.
 */
import * as THREE from "three";
import type { Quality } from "../engine/gfx.ts";
import { tag } from "../engine/tag.ts";
import { WIND_GLSL } from "../engine/wind.ts";
import { flakeSprite, FLAKE_MAX } from "./flake.ts";
import { roofTexture, SKY_NOW } from "./weathered.ts";

/** The most of each at once: streaks, flakes, splashes with eaves' drips, and whether the far curtains are hung. */
export const FALLING: Record<Quality, { rain: number; snow: number; hits: number; far: boolean }> = {
  low: { rain: 260, snow: 208, hits: 0, far: false },
  medium: { rain: 1500, snow: 880, hits: 160, far: true },
  high: { rain: 4200, snow: 2240, hits: 520, far: true },
  ultra: { rain: 4500, snow: 3600, hits: 800, far: true },
  cinematic: { rain: 7000, snow: 5600, hits: 1200, far: true },
};

const h01 = (k: number, n: number) => {
  const v = Math.sin(k * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const seeds = (n: number, per: number) => Float32Array.from({ length: n * per }, (_, i) => h01(Math.floor(i / per) + 1, (i % per) + 1));

/** what light a drop finds even in the dark: lamps, a wet sky */
const NIGHT = new THREE.Color(0.055, 0.062, 0.078);
/** shared by everything here; written once a frame by `Falling.update` */
const AIR = {
  uCam: { value: new THREE.Vector3() }, uFocus: { value: new THREE.Vector2() },
  /** metres the rain has fallen and blown, and the snow */
  uRun: { value: new THREE.Vector4() },
  uBlow: { value: 0 }, uTime: { value: 0 }, uHard: { value: 0 }, uWet: { value: 0 }, uPx: { value: 400 },
  uLight: { value: new THREE.Color(1, 1, 1) }, vkSky: { value: SKY_NOW }, vkRoof: { value: roofTexture },
};
/** metres a second: how fast rain falls in still air, how much faster in a gale, and how far a gale carries it */
export const RAIN = { fall: 17, gale: 7, blow: 9 } as const;

const ROOF_GLSL = /* glsl */ `
uniform vec4 vkSky[4]; uniform highp sampler2D vkRoof;
const float NOWHERE = -1e4;
/** height of the highest thing at a place, or NOWHERE off the map */
float roofAt(vec2 p) {
  if (vkSky[1].w < 0.5) return NOWHERE;
  vec2 at = (p - vkSky[1].xy) * vkSky[1].z;
  if (max(abs(at.x), abs(at.y)) > 0.49) return NOWHERE;
  return textureLod(vkRoof, vec2(0.5 + at.x, 0.5 - at.y), 0.0).r + vkSky[3].x;
}`;

const RAIN_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uCam; uniform vec4 uRun; uniform float uBlow, uTime, uHard, uPx;
varying vec3 vR;
${WIND_GLSL}
${ROOF_GLSL}
void main() {
  // three depths of rain: fine drops at arm's length, streaks across the yard, a grey comb against the far trees
  float s = aSeed.w, far = step(0.3, s) + step(0.68, s);
  vec3 box = far < 0.5 ? vec3(9.0, 8.0, 9.0) : far < 1.5 ? vec3(26.0, 16.0, 26.0) : vec3(68.0, 26.0, 68.0);
  float pace = 0.8 + 0.5 * fract(s * 57.3);
  vec3 p = aSeed.xyz * box;
  p.y -= uRun.x * pace;
  p.xz += VWIND * uRun.y * pace;
  vec3 c = uCam + vec3(0.0, box.y * 0.1, 0.0), o = mod(p - c, box) - box * 0.5, w = c + o;
  vec3 go = normalize(vec3(VWIND.x * uBlow * ${RAIN.blow.toFixed(1)}, -${RAIN.fall.toFixed(1)} - uBlow * ${RAIN.gale.toFixed(1)}, VWIND.y * uBlow * ${RAIN.blow.toFixed(1)}));
  float d = distance(w, uCam), len = (far < 0.5 ? 0.2 : far < 1.5 ? 0.5 : 1.3) * (0.6 + 0.6 * fract(s * 91.7));
  len = min(len, 0.075 * d * (0.7 + 0.5 * fract(s * 33.1))); // never longer than a tenth of the picture
  float thin = far < 0.5 ? 0.0022 : far < 1.5 ? 0.005 : 0.012, px = d / uPx, wide = clamp(thin, 0.75 * px, 1.0 * px); // half a width: two pixels at most
  vec3 side = normalize(cross(go, w - uCam));
  vec3 e = abs(o) / (box * 0.5);
  float a = (1.0 - smoothstep(0.72, 1.0, max(e.x, e.z))) * (1.0 - smoothstep(0.85, 1.0, e.y)) * smoothstep(0.5, 1.6, d) * mix(1.0, min(1.0, thin / wide), 0.3);
  // each depth keeps to its own distance, so nothing meant for the trees is drawn across the lens
  a *= far < 0.5 ? 1.0 : far < 1.5 ? smoothstep(2.5, 5.0, d) : smoothstep(9.0, 15.0, d);
  // it comes in sheets, on the same gusts that bend the trees
  a *= mix(1.0, 0.25 + 1.5 * smoothstep(0.25, 0.8, vGust(w.xz, uTime)), 0.35 + 0.6 * uBlow);
  if (w.y < roofAt(w.xz)) a = 0.0;
  vR = vec3(position.xy, min(0.9, a * (far < 0.5 ? 1.0 : far < 1.5 ? 1.25 : 1.0) * (0.7 + 0.3 * uHard)));
  w += side * position.x * wide - go * position.y * len;
  gl_Position = a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const RAIN_FRAG = /* glsl */ `
uniform vec3 uLight; uniform vec4 vkSky[4];
varying vec3 vR;
void main() {
  float a = vR.z * smoothstep(1.0, 0.35, abs(vR.x)) * smoothstep(0.0, 0.12, vR.y) * smoothstep(1.0, 0.5, vR.y);
  if (a < 0.004) discard;
  gl_FragColor = vec4(uLight * vec3(1.02, 1.05, 1.1) + vec3(0.62, 0.73, 1.0) * vkSky[2].w * 0.5, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const HIT_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uCam; uniform vec2 uFocus; uniform vec4 uRun; uniform float uTime, uHard, uWet, uPx;
varying vec4 vH;
${WIND_GLSL}
${ROOF_GLSL}
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vH = vec4(0.0);
  vec3 up = vec3(0.0, 1.0, 0.0), at;
  float a, wide, tall, life;
  if (aSeed.w > 0.84) {
    // the haze of broken drops that hangs over ground under heavy rain
    vec2 p = mod(aSeed.xy * 26.0 + VWIND * uRun.y * 0.12 - uFocus, 26.0) - 13.0 + uFocus;
    float y = roofAt(p);
    if (y < -9000.0) return;
    life = 2.0;
    at = vec3(p.x, y - 0.04, p.y);
    wide = 1.1 + 1.3 * fract(aSeed.w * 77.0);
    tall = 0.22 + 0.2 * fract(aSeed.w * 191.0);
    a = 0.13 * uHard * smoothstep(0.2, 0.9, vGust(p, uTime)) * smoothstep(2.5, 5.0, distance(at, uCam)) * smoothstep(13.0, 10.0, distance(p, uFocus));
  } else if (aSeed.w < 0.56) {
    // a splash: a new spot in the yard each time
    float run = uTime * 3.1 + aSeed.z * 13.0, n = floor(run);
    life = fract(run);
    vec2 p = vec2(hash1(vec2(aSeed.x * 311.0, n)), hash1(vec2(n, aSeed.y * 173.0))) * 22.0;
    p = mod(p - uFocus, 22.0) - 11.0 + uFocus;
    float y = roofAt(p);
    if (y < -9000.0 || hash1(vec2(n, aSeed.x * 97.0)) > uHard * mix(0.45, 1.25, vGust(p, uTime))) return;
    at = vec3(p.x, y + 0.01, p.y);
    float big = 0.6 + 0.8 * fract(aSeed.w * 77.0);
    wide = 0.065 * big * (0.45 + 0.75 * life);
    tall = 0.075 * big * (1.0 - (life - 0.4) * (life - 0.4) * 1.6);
    a = 0.6 * (1.0 - life);
  } else {
    // an eave: walk out from a spot until the height drops away, and let go there
    vec2 p = mod(aSeed.xy * 30.0 - uFocus, 30.0) - 15.0 + uFocus;
    float turn = aSeed.z * 6.2832, h = roofAt(p), low = h;
    vec2 stp = vec2(cos(turn), sin(turn)) * 0.4;
    bool found = false;
    for (int i = 0; i < 12; i++) {
      p += stp;
      low = roofAt(p);
      if (h - low > 1.3 && h - low < 14.0) { p += stp * 0.25; low = roofAt(p); found = true; break; }
      h = low;
    }
    if (!found || low < -9000.0) return;
    float drop = h - low - 0.1, fallT = sqrt(drop / 4.9), every = fallT + 0.35 + (1.0 - uWet) * 2.5 + fract(aSeed.w * 41.0) * 0.8;
    float t = mod(uTime + aSeed.w * 97.0, every);
    if (t > fallT + 0.18) return;
    life = -1.0;
    if (t < fallT) { at = vec3(p.x, h - 0.1 - 4.9 * t * t, p.y); wide = 0.011; tall = 0.05 + t * 0.32; a = 0.75; }
    else { life = (t - fallT) / 0.18; at = vec3(p.x, low + 0.01, p.y); wide = 0.13 * (0.4 + life); tall = 0.12 * (1.0 - life * 0.6); a = 0.8 * (1.0 - life); }
    a *= smoothstep(0.12, 0.4, uWet);
  }
  float d = distance(at, uCam);
  a *= smoothstep(0.6, 1.4, d) * (1.0 - smoothstep(16.0, 24.0, d));
  if (a < 0.01) return;
  wide = max(wide, 0.7 * d / uPx);
  vec3 side = normalize(cross(up, at - uCam));
  vH = vec4(position.xy, a, life);
  gl_Position = projectionMatrix * viewMatrix * vec4(at + side * position.x * wide + up * position.y * tall, 1.0);
}`;
const HIT_FRAG = /* glsl */ `
uniform vec3 uLight; uniform vec4 vkSky[4];
varying vec4 vH;
void main() {
  float x = abs(vH.x), y = vH.y, a;
  if (vH.w < 0.0) a = (1.0 - x) * smoothstep(1.0, 0.3, y);
  else if (vH.w > 1.5) a = (1.0 - x) * (1.0 - x) * (1.0 + 2.0 * x) * (1.0 - y) * (1.0 - y) * smoothstep(0.0, 0.12, y);
  else {
    // a crown: thin walls flaring out, beads thrown off its rim, a bright foot
    float wall = 0.3 + 0.45 * y, crown = smoothstep(0.4, 0.0, abs(x - wall)) * smoothstep(0.8, 0.1, y) * 0.6;
    vec2 b = vec2(x - 0.25 - 0.6 * vH.w, y - 0.75 + 0.35 * vH.w), b2 = vec2(vH.x + 0.12, y - 0.9 + 0.5 * vH.w);
    float beads = smoothstep(0.13, 0.05, length(b)) + smoothstep(0.12, 0.05, length(b2));
    a = max(crown, beads * 0.8) + smoothstep(0.22, 0.0, y) * (1.0 - x) * 0.8;
  }
  a *= vH.z;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uLight * 1.25 + vec3(0.62, 0.73, 1.0) * vkSky[2].w * 0.5, min(a, 0.85));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const FAR_VERT = /* glsl */ `
varying vec3 vRay;
void main() { vRay = position; gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position, 1.0); }`;
const FAR_FRAG = /* glsl */ `
uniform float uHard, uBlow, uTime, uShelf, uSnowy; uniform vec3 uLight; uniform vec4 vkSky[4];
varying vec3 vRay;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ns(vec2 p, float wrap) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, wrap), x1 = mod(i.x + 1.0, wrap);
  return mix(mix(h1(vec2(x0, i.y)), h1(vec2(x1, i.y)), f.x), mix(h1(vec2(x0, i.y + 1.0)), h1(vec2(x1, i.y + 1.0)), f.x), f.y);
}
void main() {
  vec3 r = normalize(vRay);
  float az = atan(r.x, r.z) / 6.28318 + 0.5, up = r.y;
  // curtains: broad falls of rain drifting along the horizon, each combed by its own streaks and raked by the wind
  float lean = az + up * uBlow * 0.09;
  float broad = ns(vec2(lean * 11.0 - uTime * 0.012 * (0.4 + uBlow), 3.0), 11.0) * 0.65 + ns(vec2(lean * 29.0 - uTime * 0.03 * (0.4 + uBlow), 9.0), 29.0) * 0.35;
  float comb = ns(vec2(lean * 420.0, up * 3.0 + uTime * 0.7), 420.0) * 0.5 + ns(vec2(lean * 170.0, up * 1.5 + uTime * 0.4), 170.0) * 0.5;
  float veil = smoothstep(0.32, 0.78, broad) * mix(0.7 + 0.5 * comb, 1.0, uSnowy) * uHard;
  veil *= smoothstep(-0.12, 0.02, up) * smoothstep(0.42, 0.05, up) * 0.62;
  // the shelf: a storm's dark rolling edge, low over the land it comes from
  float bank = 0.5 + 0.5 * cos((az - 0.5) * 6.28318 - atan(0.952, 0.305));
  vec2 q = vec2(az * 18.0 - uTime * 0.006, up * 9.0);
  float roll = ns(q, 18.0) * 0.5 + ns(q * vec2(3.0, 2.3) + vec2(-uTime * 0.02, uTime * 0.013), 54.0) * 0.32 + ns(q * vec2(9.0, 6.0) + vec2(0.0, -uTime * 0.03), 162.0) * 0.18;
  float under = 0.07 + 0.05 * bank + (roll - 0.5) * 0.07;
  float shelf = uShelf * smoothstep(under - 0.012, under + 0.05, up) * smoothstep(0.62, 0.2, up - bank * 0.12 + (roll - 0.5) * 0.3) * (0.3 + 0.65 * bank);
  vec3 dark = uLight * mix(vec3(0.2, 0.215, 0.27), vec3(0.5, 0.52, 0.58), smoothstep(0.35, 0.8, roll) * (1.0 - smoothstep(0.0, 0.16, abs(up - under - 0.05))));
  float lit = vkSky[2].w * pow(max(dot(r, normalize(vkSky[2].xyz * vec3(1.0, 0.6, 1.0))), 0.0), 10.0);
  dark += vec3(0.55, 0.62, 0.95) * lit * (0.35 + 0.9 * roll);
  vec3 col = mix(uLight * mix(vec3(0.56, 0.6, 0.68), vec3(1.05), uSnowy) + vec3(0.5, 0.58, 0.8) * lit * 0.4, dark, shelf / max(shelf + veil * (1.0 - shelf), 1e-3));
  float a = shelf + veil * (1.0 - shelf);
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** the far curtains hang this many metres off */
const FAR = 150;

const material = (vertexShader: string, fragmentShader: string, more: object = {}) =>
  new THREE.ShaderMaterial({ uniforms: { ...AIR, ...more }, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide });

/** a thin upright card per drop: x -1..1 across, y 0..1 up. A streak is one triangle, drawn out to a point behind */
function cards(name: string, mat: THREE.Material, streak = false) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(streak ? [-1, 0, 0, 1, 0, 0, 0, 1, 0] : [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex(streak ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]);
  const m = tag(new THREE.Mesh(g, mat), "fx");
  m.name = name;
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 5;
  return m;
}
function fill(m: THREE.Mesh, n: number) {
  const g = m.geometry as THREE.InstancedBufferGeometry;
  g.dispose(); // the graphics card holds the last preset's count
  g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds(n, 4), 4));
}

function flakeMaterial(): THREE.PointsMaterial {
  const m = new THREE.PointsMaterial({ color: 0xf2f5ed, size: 0.13, map: flakeSprite(), transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  m.onBeforeCompile = (shader) => {
    shader.uniforms = Object.assign(shader.uniforms ?? {}, AIR);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nuniform vec3 uCam; uniform vec4 uRun; uniform float uBlow, uTime;\n${WIND_GLSL}\n${ROOF_GLSL}`)
      .replace("#include <begin_vertex>", `
        // near flakes are few and turn over as they fall; the far ones are a drift of specks
        float s = fract(position.x * 91.7 + position.z * 37.1), near = step(s, 0.28);
        vec3 box = mix(vec3(34.0, 17.0, 34.0), vec3(11.0, 9.0, 11.0), near), p = position * box;
        float pace = 0.65 + 0.7 * fract(s * 57.0), ph = s * 60.0;
        p.y -= uRun.z * pace;
        p.xz += VWIND * uRun.w * pace;
        p.xz += vec2(sin(uTime * (0.7 + pace * 0.5) + ph), cos(uTime * (0.5 + pace * 0.4) + ph * 1.7)) * (0.35 + 0.3 * pace);
        vec3 c = uCam + vec3(0.0, box.y * 0.1, 0.0), o = mod(p - c, box) - box * 0.5, e = abs(o) / (box * 0.5);
        vec3 transformed = c + o;
        float flake = (0.55 + 0.75 * fract(s * 23.0)) * (0.62 + 0.38 * abs(sin(uTime * (1.6 + pace * 2.0) + ph)));
        flake *= mix(1.25, 0.6, near) * (1.0 - smoothstep(0.75, 1.0, max(e.x, e.z))) * smoothstep(0.4, 1.4, distance(transformed, uCam));
        if (transformed.y < roofAt(transformed.xz)) flake = 0.0;`)
      .replace("gl_PointSize = size;", "gl_PointSize = size * flake;")
      .replace("#include <logdepthbuf_vertex>", `gl_PointSize = min(gl_PointSize, scale * ${FLAKE_MAX});\n#include <logdepthbuf_vertex>`);
  };
  m.customProgramCacheKey = () => "flakes2";
  return m;
}

export type FallKind = "clear" | "rain" | "snow";

export class Falling {
  readonly root = tag(new THREE.Group(), "fx");
  readonly rain = cards("rain", material(RAIN_VERT, RAIN_FRAG), true);
  readonly hits = cards("rain-hits", material(HIT_VERT, HIT_FRAG));
  readonly snow: THREE.Points;
  readonly far: THREE.Mesh;
  /** 0..1, how far the storm's shelf has come up */
  readonly shelf = { value: 0 };
  readonly #snowy = { value: 0 };
  #n = FALLING.low;
  #size = new THREE.Vector2();

  constructor(q: Quality) {
    this.snow = tag(new THREE.Points(new THREE.BufferGeometry(), flakeMaterial()), "fx");
    this.snow.name = "snow";
    this.snow.frustumCulled = this.snow.visible = false;
    this.snow.renderOrder = 5;
    const ring = new THREE.CylinderGeometry(FAR, FAR, FAR * 1.1, 40, 1, true);
    ring.translate(0, FAR * 0.38, 0);
    this.far = tag(new THREE.Mesh(ring, material(FAR_VERT, FAR_FRAG, { uShelf: this.shelf, uSnowy: this.#snowy })), "fx");
    this.far.name = "rain-far";
    this.far.frustumCulled = this.far.visible = false;
    this.far.renderOrder = 1;
    this.root.add(this.far, this.rain, this.hits, this.snow);
    for (const o of this.root.children) o.onBeforeRender = (renderer, scene, camera) => this.#light(renderer, scene, camera);
    this.retier(q);
  }

  /** A change of preset takes hold at once: the layers are filled again to its counts. */
  retier(q: Quality) {
    this.#n = FALLING[q];
    fill(this.rain, this.#n.rain);
    fill(this.hits, Math.max(1, this.#n.hits));
    this.snow.geometry.dispose();
    this.snow.geometry.setAttribute("position", new THREE.BufferAttribute(seeds(this.#n.snow, 3), 3));
  }

  /** how many drops or flakes a fall of this weight is made of */
  count(kind: FallKind, amount: number) {
    return kind === "clear" ? 0 : Math.floor(this.#n[kind] * amount);
  }

  #light(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const t = renderer.getRenderTarget();
    AIR.uPx.value = (t ? t.height : renderer.getDrawingBufferSize(this.#size).y) * 0.5 * camera.projectionMatrix.elements[5];
    // drops are small lenses: they carry the air's own light, warm at dusk and dim at night
    if (!scene.fog) return;
    AIR.uLight.value.copy(scene.fog.color).multiplyScalar(1.45).add(NIGHT);
    (this.snow.material as THREE.PointsMaterial).color.copy(scene.fog.color).multiplyScalar(1.8).addScalar(0.14);
  }

  update(dt: number, eye: THREE.Vector3, ahead: { x: number; z: number }, time: number, kind: FallKind, amount: number, wind: number, wet: number, open: boolean) {
    const n = this.count(kind, amount), run = AIR.uRun.value;
    this.rain.visible = kind === "rain" && n > 0;
    this.snow.visible = kind === "snow" && n > 0;
    this.hits.visible = this.#n.hits > 0 && open && SKY_NOW[7] > 0 && (kind === "rain" || wet > 0.25) && kind !== "snow";
    this.far.visible = this.#n.far && open && (kind !== "clear" || this.shelf.value > 0.02);
    (this.rain.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    (this.hits.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#n.hits;
    this.snow.geometry.setDrawRange(0, n);
    AIR.uCam.value.copy(eye);
    AIR.uFocus.value.set(ahead.x, ahead.z);
    AIR.uTime.value = time % 3600;
    AIR.uBlow.value = wind;
    AIR.uHard.value = kind === "clear" ? 0 : amount;
    AIR.uWet.value = wet;
    this.#snowy.value = kind === "snow" ? 1 : 0;
    // wrapped at a common multiple of every box, so nothing jumps when the count starts again
    run.x = (run.x + dt * (RAIN.fall + wind * RAIN.gale)) % 1e4;
    run.y = (run.y + dt * wind * RAIN.blow) % 1e4;
    run.z = (run.z + dt * (1.15 + wind * 0.5)) % 1e4;
    run.w = (run.w + dt * wind * 4) % 1e4;
  }
}
