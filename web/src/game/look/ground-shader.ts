import type * as THREE from "three";
import { fieldMaps, GROUND_SETS, TRACK_REACH, type FieldMaps, type GroundField, type GroundSet } from "./ground-field.ts";
import { GROUND_MAPS } from "./ground-textures.ts";

/**
 * The photographed ground. The painted vertex colour is still the albedo: a scan only multiplies it by its own light and
 * dark, relief, sheen and a little of its hue. Up to eight kinds of ground compete for a pixel and the tallest wins, so
 * stones stand through the mud and leaves lie on the grass; only those that take part are read.
 */

/** metres one tile of each layer covers, in file order */
export const TILE = [2.7, 1.45, 2.9, 1.9, 1.7, 3.3, 1.7, 2.3, 2.7];
/** the linear average of a stored colour layer: MID in tools/asset-pipeline/texture-array.mjs */
export const MID = 0.36;
/** cobbles and cracks have a pattern that a shifted copy would cut through, so they are never shifted */
const SHIFTS = [1, 1, 1, 1, 0, 1, 1, 1, 0];

const f = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(Number(v.toFixed(5))));
const list = (a: number[]) => `float[${a.length}](${a.map(f).join(", ")})`;

const pars = (field: boolean, track: boolean) => `
uniform highp sampler2DArray uGrCol; uniform highp sampler2DArray uGrDat; uniform float uGrBump;
uniform float uGrSet[8]; uniform vec3 uGrWay; // (ruts, damp, crags only)
${field ? "uniform highp sampler2DArray uGrCtl; uniform vec4 uGrAt;" : ""}
${track ? "uniform sampler2D uGrDst; uniform vec4 uGrDstAt;" : ""}
varying vec3 vGrSplat; varying vec3 vGrW; varying vec3 vGrN;
vec2 grN = vec2(0.0); float grR = 0.95; float grUp = 0.0; float grAO = 1.0; float grShine = 1.0;
const float GR_TILE[9] = ${list(TILE.map((t) => 1 / t))};
const float GR_SHIFT[9] = ${list(SHIFTS)};
${track ? `float grWay(vec2 p) { return (texture2D(uGrDst, (p - uGrDstAt.xy) * uGrDstAt.zw).r - 0.5) * ${f(TRACK_REACH)}; }` : ""}
`;

const body = (field: boolean, track: boolean, sky: string) => `
{
  vec2 gu = vGrW.xz;
  float gDist = length(vViewPosition);
  float nA = grNoise(gu * 0.9), nB = grNoise(gu * 0.9 + 37.0), nC = grNoise(gu * 3.7 + 11.0), nD = grNoise(gu * 9.0 + 5.0);
  float ragged = nC * 0.62 + nD * 0.38 - 0.5;
  float broad = grNoise(gu * 0.21 + 60.0), wide = grNoise(gu * 0.047 + 9.0);

  // what kind of ground this is, and the painted colour of each kind
  vec3 cTurf = vColor.rgb, cSoil = cTurf, cRock = cTurf;
  float total = max(1e-3, dot(vGrSplat, vec3(1.0)));
  vec3 kind = vGrSplat / total;
  float paved = 0.0, wet = 0.0;
  ${field ? `
  // dug faces carry half weights: they are not on the map, and keep the colour and kind of their own corners
  if (total > 0.75) {
    vec2 at = (gu + (vec2(nA, nB) - 0.5) * 1.3 + (vec2(nC, nD) - 0.5) * 0.4 - uGrAt.xy) * uGrAt.zw;
    vec4 a = texture(uGrCtl, vec3(at, 0.0)), b = texture(uGrCtl, vec3(at, 1.0)), c = texture(uGrCtl, vec3(at, 2.0));
    cTurf = a.rgb; cSoil = b.rgb; cRock = c.rgb;
    kind = vec3(a.a, b.a, max(0.0, 1.0 - a.a - b.a));
    paved = max(0.0, c.a * 2.0 - 1.0); wet = max(0.0, 1.0 - c.a * 2.0);
  }` : ""}
  // turf worn down round a hole carries weights that add up to more than one (engine/digMesh.ts): earth, in the colour of its own corners
  float worn = clamp(total - 1.0, 0.0, 1.0);
  kind = mix(kind, vec3(0.0, 1.0, 0.0), worn); cSoil = mix(cSoil, vColor.rgb, smoothstep(0.0, 0.5, worn));
  float steep = smoothstep(0.93, 0.74, vGrUp + ragged * 0.12);
  // a wooded hillside is moss and dark earth, and rock only where it is too steep to hold them
  float freed = total > 0.75 ? kind.z * uGrWay.z * smoothstep(0.58, 0.7, vGrUp + ragged * 0.12) : 0.0;
  kind.z -= freed; kind.x += freed * smoothstep(0.38, 0.6, nA * 0.45 + broad * 0.55);
  cTurf = mix(cTurf, vec3(0.062, 0.078, 0.024), freed); cSoil = mix(cSoil, vec3(0.08, 0.06, 0.038), freed);
  cRock *= mix(vec3(1.0), vec3(0.62, 0.57, 0.46), uGrWay.z);
  kind.x = smoothstep(0.3, 0.7, kind.x + ragged * 0.7);
  kind.z = smoothstep(0.3, 0.7, kind.z + ragged * 0.6);
  kind.xz /= max(1.0, kind.x + kind.z);
  float grass_ = kind.x, stone_ = kind.z, bare = 1.0 - kind.x - kind.z;

  // the way: worn earth with an edge of its own, two wheel ruts and a crown the wheels miss
  float way = 0.0, rut = 0.0, rutSlope = 0.0, wayAt = 9.0;
  ${track ? `
  wayAt = grWay(gu);
  way = 1.0 - smoothstep(-0.3, 0.3, wayAt + ragged * 1.5 + (nA - 0.5) * 0.9);
  float crown = 0.0;
  if (uGrWay.x > 0.0 && way > 0.0) {
    float wheel = wayAt + 1.15 + (nB - 0.5) * 0.35, used = smoothstep(0.2, 0.55, grNoise(gu * 0.17 + 21.0)) * uGrWay.x;
    rut = exp(-wheel * wheel * 16.0) * used * way;
    rutSlope = wheel * rut;
    crown = smoothstep(-1.45, -1.9, wayAt + ragged * 0.8) * smoothstep(0.42, 0.7, grNoise(gu * 0.13 + 70.0) + ragged * 0.4) * uGrWay.x;
  }
  way *= 1.0 - paved;
  grass_ = mix(grass_, crown * 0.4, way); bare *= 1.0 - way; stone_ *= 1.0 - way;` : ""}
  float cobbles = smoothstep(0.3, 0.7, paved + ragged * 0.7);
  // sunk and silted here and there: a worn street, not a new one
  float silt = smoothstep(0.54, 0.72, broad * 0.55 + nA * 0.45 + ragged * 0.25) * 0.85;
  float bank = smoothstep(0.12, 0.45, wet + ragged * 0.25) * (1.0 - steep * 0.7);

  float w[8];
  float drift = smoothstep(0.42, 0.62, broad * 0.65 + nA * 0.35 + ragged * 0.25);
  w[0] = grass_ * (1.0 - drift); w[1] = grass_ * drift;
  // (no leaves lie on earth that was just trodden)
  float patch_ = max(smoothstep(0.0, 0.3, worn), smoothstep(0.46, 0.64, grNoise(gu * 0.31 + 90.0) * 0.7 + nB * 0.3 + ragged * 0.2));
  w[2] = bare * (1.0 - patch_); w[3] = bare * patch_;
  w[4] = way * (1.0 - grass_); w[5] = stone_; w[6] = 0.0; w[7] = 0.0;
  float rest = 1.0;
  float paving = cobbles * (1.0 - silt); rest -= paving;
  float muddy = max(bank * (1.0 - stone_), max(uGrWet * smoothstep(0.35, 0.75, nA + rut) * (way + bare * 0.5), rut * 0.6)) * rest;
  for (int i = 0; i < 6; i++) w[i] *= rest - muddy;
  w[6] = paving; w[7] = muddy;

  // steep faces are read from the side they face, not from above, where they would smear
  vec3 side = abs(vGrN);
  bool fromSide = vGrUp + ragged * 0.1 < 0.6, alongZ = side.x > side.z;
  vec2 gp = fromSide ? (alongZ ? vGrW.zy : vGrW.xy) : gu;
  vec3 dx3 = dFdx(vGrW), dy3 = dFdy(vGrW);
  vec2 dx = fromSide ? (alongZ ? dx3.zy : dx3.xy) : dx3.xz, dy = fromSide ? (alongZ ? dy3.zy : dy3.xy) : dy3.xz;
  // no visible repeat: patches a few metres wide each read the tile at an offset of their own
  float pick = grNoise(gu * 0.19 + 3.0) * 7.0, pickAt = floor(pick);
  float next = smoothstep(0.36, 0.64, pick - pickAt + ragged * 0.35);
  vec2 offA = sin(vec2(3.1, 7.3) * pickAt), offB = sin(vec2(3.1, 7.3) * (pickAt + 1.0));
  float gFar = smoothstep(16.0, 55.0, gDist);

  // where the sward stands the ground is its own shade: dark and quiet between the blades, near the eye where they are drawn
  float under_ = grass_ * (1.0 - way) * (1.0 - smoothstep(14.0, 40.0, gDist)), calm_ = smoothstep(14.0, 70.0, gDist);
  vec4 got[8]; float best = 0.0, sum = 0.0;
  for (int i = 0; i < 8; i++) {
    got[i] = vec4(${MID}, ${MID}, ${MID}, 0.5);
    if (w[i] < 0.012) { w[i] = 0.0; continue; }
    int k = int(uGrSet[i] + 0.5); float s = GR_TILE[k], m = GR_SHIFT[k], L = float(k);
    vec4 c = vec4(0.0);
    if (gFar < 0.99) {
      c = textureGrad(uGrCol, vec3(gp * s + offA * m, L), dx * s, dy * s);
      if (m > 0.5 && next > 0.01) c = mix(c, textureGrad(uGrCol, vec3(gp * s + offB, L), dx * s, dy * s), next);
    }
    // a second, wider read takes over with distance
    if (gFar > 0.01) { float q = s * 0.23; c = mix(c, textureGrad(uGrCol, vec3(gp.yx * q + 0.37, L), dx.yx * q, dy.yx * q), gFar); }
    float keep_ = (1.0 - 0.5 * calm_) * (1.0 - 0.5 * under_) * (i == 2 || i == 3 ? 0.7 : 1.0);
    c.rgb = mix(vec3(${MID}), c.rgb, keep_);
    got[i] = c;
    w[i] *= 0.12 + c.a; best = max(best, w[i]);
  }
  // the tallest wins, with a hand's breadth of mixing
  for (int i = 0; i < 8; i++) { w[i] = max(0.0, w[i] - best * 0.42); w[i] *= w[i]; sum += w[i]; }
  vec3 gw = vec3(0.0), paint = vec3(0.0), nrm = vec3(0.0); float high = 0.0, rough = 0.0, ao = 0.0, read_ = 0.0;
  for (int i = 0; i < 8; i++) {
    w[i] /= max(1e-6, sum);
    if (w[i] <= 0.0) continue;
    vec3 own = i < 2 ? mix(cTurf, cSoil * vec3(0.72, 0.86, 0.5), way * 0.4) : i == 5 ? cRock : cSoil;
    paint += own * got[i].rgb * (w[i] / ${MID}); high += got[i].a * w[i];
    gw += w[i] * (i < 2 ? vec3(1.0, 0.0, 0.0) : i == 5 || i == 6 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0));
    if (w[i] < 0.06) continue;
    int k = int(uGrSet[i] + 0.5); float s = GR_TILE[k];
    vec4 d = textureGrad(uGrDat, vec3(gp * s + (next > 0.5 ? offB : offA) * GR_SHIFT[k], float(k)), dx * s, dy * s);
    nrm.xy += (d.xy * 2.0 - 1.0) * w[i]; rough += d.z * w[i]; ao += d.w * w[i]; read_ += w[i];
  }
  nrm.xy /= max(1e-3, read_); rough /= max(1e-3, read_); ao /= max(1e-3, read_);

  // the land itself is not one tone: broad drifts of light and shade, warm and cool
  paint *= 0.84 + 0.32 * (wide * 0.55 + broad * 0.45);
  paint *= mix(vec3(1.0), mix(vec3(0.93, 1.02, 1.02), vec3(1.1, 1.0, 0.8), grNoise(gu * 0.09 + 33.0)), gw.x * 0.75);
  // beds in the rock, tilted and broken, that stand out on every steep face
  float lay = vGrW.y * 1.5 + (vGrW.x + vGrW.z) * 0.09 + grNoise(gu * 0.3) * 1.3 + ragged * 0.35;
  float beds = grNoise(vec2(lay, 4.5)) * 0.6 + grNoise(vec2(lay * 2.9, 9.5)) * 0.4;
  float shelf = steep * stone_;
  paint *= 1.0 + (beds - 0.5) * 1.1 * shelf;
  // wheels press the way down and dark; its edges and the foot of a bank stay damp
  paint *= 1.0 - 0.3 * rut;
  float damp_ = clamp(max(bank * 0.8, uGrWay.y * (gw.y + gw.x * 0.4)), 0.0, 1.0);
  float pooled = damp_ * smoothstep(0.52, 0.2, high + ragged * 0.25);
  paint *= 1.0 - 0.34 * damp_ - 0.2 * pooled;
  paint *= 1.0 - 0.45 * under_;
  // hooves and carts carry the earth over the stones: a paved square is never one clean tone
  float film = w[6] * smoothstep(0.34, 0.66, wide * 0.4 + grNoise(gu * 0.42 + 14.0) * 0.4 + nB * 0.2);
  paint *= mix(vec3(1.0), vec3(0.62, 0.54, 0.44), film * 0.8);
  // a hollow holds a mirror only while it is wet: in dry weather the ruts showed strips of sky
  pooled *= mix(0.2, 1.0, max(uGrWet, smoothstep(0.25, 0.6, uGrWay.y)));

  diffuseColor.rgb = diffuse * paint;
  float near_ = 1.0 - smoothstep(60.0, 150.0, gDist) * 0.75;
  vec2 bump_ = nrm.xy * uGrBump * 1.25 * near_;
  if (fromSide) { grUp = bump_.y; grN = alongZ ? vec2(0.0, bump_.x) : vec2(bump_.x, 0.0); }
  else grN = bump_;
  grUp += (grNoise(vec2(lay + 0.12, 4.5)) - grNoise(vec2(lay, 4.5))) * 2.2 * shelf * near_;
  ${track ? `
  if (rut > 0.01) {
    vec2 out_ = vec2(grWay(gu + vec2(0.4, 0.0)), grWay(gu + vec2(0.0, 0.4))) - wayAt;
    grN -= out_ * rutSlope * 7.0;
  }` : ""}
  grR = mix(clamp(rough, 0.45, 1.0), 0.16, pooled * 0.85);
  grAO = mix(1.0, ao, 0.85) * (1.0 - 0.25 * rut);
  // earth and gravel are matt and full of small shade: a plain surface would mirror the sky brighter than its own colour
  grShine = mix(0.25, 1.0, max(pooled, uGrWet * 0.6));
  // water gathers in ruts and between the stones first
  grDip = rut * 0.4 + (0.5 - high) * 0.22;
  ${sky}
}`;

export type PhotoGround = { field: GroundField | null; maps?: FieldMaps };

/** Write the photographed ground into a terrain's program. `sky` is the weather code it shares with the painted ground. */
export function photoGround(shader: THREE.WebGLProgramParametersWithUniforms, own: PhotoGround, bump: number, sky: { pars: string; color: string; light: string }) {
  const { field } = own, set: GroundSet = field?.set ?? GROUND_SETS.cave;
  if (field) own.maps ??= fieldMaps(field);
  const maps = own.maps, track = !!maps?.track;
  Object.assign(shader.uniforms, GROUND_MAPS, {
    uGrBump: { value: bump },
    uGrSet: { value: [...set.turf, ...set.soil, set.track, set.rock, set.stone, 3] },
    uGrWay: { value: [field?.ruts ?? 0, set.damp, set.crag ?? 0] },
    // the photographs bring their own mottle: only a little of the painted one stays on top
    uPaintAmount: { value: 0.3 },
    ...(maps && { uGrCtl: { value: maps.control }, uGrAt: { value: maps.place } }),
    ...(track && { uGrDst: { value: maps!.track }, uGrDstAt: { value: maps!.trackPlace } }),
  });
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec3 splat;\nvarying vec3 vGrSplat;\nvarying vec3 vGrW;\nvarying vec3 vGrN;\nvarying float vGrUp;")
    .replace("#include <project_vertex>", "#include <project_vertex>\nvGrSplat = splat;\nvGrW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGrN = normalize(mat3(modelMatrix) * objectNormal);\nvGrUp = vGrN.y;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${pars(!!field, track)}\n${sky.pars}`)
    .replace("#include <color_fragment>", `#include <color_fragment>\n${body(!!field, track, sky.color)}`)
    .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = grR;")
    // standing water is a mirror, and nothing painted after it may dull it
    .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.06, smoothstep(0.35, 0.85, grPud));")
    .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\ngrShine = max(grShine, smoothstep(0.1, 0.5, grPud)); material.specularColor *= grShine; material.specularColorBlended *= grShine; material.specularF90 *= grShine;")
    .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(grN.x, grUp * (1.0 - grPud), grN.y, 0.0)).xyz);")
    .replace("#include <aomap_fragment>", "#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= grAO; reflectedLight.indirectSpecular *= grAO;")
    .replace("#include <opaque_fragment>", `${sky.light}\n#include <opaque_fragment>`);
}
