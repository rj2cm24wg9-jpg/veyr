import * as THREE from "three";
import { DriftLayer } from "./drift.ts";
import { GROUND_SKY } from "./ground.ts";
import { snowTracks } from "./snowtracks.ts";
import { tag } from "./tag.ts";

/** Cheap, data-only atmosphere knobs per land. The weather itself is systems/weather.ts. */
export type AtmosphereProfile = {
  fog: number;
  fogMix: number;
  shafts: number;
  haze: number;
  weatherTint: number;
};

export const ATMOSPHERE: Record<string, AtmosphereProfile> = {
  over: { fog: 0.006, fogMix: 0.22, shafts: 0.9, haze: 0.05, weatherTint: 0xffffff },
  kingdom: { fog: 0.0048, fogMix: 0.3, shafts: 0.62, haze: 0.035, weatherTint: 0xfff4e2 },
  mire: { fog: 0.031, fogMix: 0.84, shafts: 0.28, haze: 0.2, weatherTint: 0xd7e6d0 },
  keep: { fog: 0.018, fogMix: 0.9, shafts: 0.14, haze: 0.12, weatherTint: 0xdce4ef },
  waste: { fog: 0.009, fogMix: 0.72, shafts: 0.2, haze: 0.14, weatherTint: 0xe6e1d9 },
};

export type WeatherKind = "clear" | "rain" | "snow";

/** Seconds (time constants) for the ground to soak in the rain, and to dry once it stops. */
export const SOAK_S = 5;
export const DRY_S = 80;

/**
 * How wet the ground is after `dt` seconds under `rain` (0..1). It soaks fast and dries slowly, so puddles and
 * dark earth are still there when the sky has cleared.
 */
export function soakStep(wet: number, rain: number, dt: number): number {
  const to = Math.min(1, Math.max(0, rain) * 1.5);
  return wet + (to - wet) * (1 - Math.exp(-Math.max(0, dt) / (to > wet ? SOAK_S : DRY_S)));
}

/** Seconds (time constants) for snow to settle, to thaw, to wash off in rain and to fade in a hard frost. */
export const SETTLE_S = 25;
export const THAW_S = 90;
export const WASH_S = 15;
export const FROST_S = 900;
/** How much rain a thaw's meltwater drips are worth, to the puddles' rings. */
export const DRIP = 0.3;

/** Ground wetter than this is soft enough to take a footprint with no snow on it. */
export const MUD_SOFT = 0.15;

/** A flake close to the lens is never wider than this share of half the screen's height. */
export const FLAKE_MAX = 0.03;

/** A small soft round dot: without one a point sprite is a hard square. */
export function flakeSprite(n = 16): THREE.DataTexture {
  const px = new Uint8Array(n * n * 4).fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
    const t = Math.min(1, Math.max(0, (1 - d) / 0.55));
    px[(y * n + x) * 4 + 3] = Math.round(255 * t * t * (3 - 2 * t));
  }
  const map = new THREE.DataTexture(px, n, n);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function flakeMaterial(size: number): THREE.PointsMaterial {
  // the soft edge takes some of the dot away, so it is a little wider and denser than the square it replaces
  const m = new THREE.PointsMaterial({ color: 0xf2f5ed, size: size * 1.3, map: flakeSprite(), transparent: true, opacity: 0.85, depthWrite: false, fog: false });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <logdepthbuf_vertex>", `gl_PointSize = min(gl_PointSize, scale * ${FLAKE_MAX});\n#include <logdepthbuf_vertex>`);
  };
  return m;
}

/** How deep the snow lies after `dt` seconds (0..1): it builds while it falls and keeps as long as it freezes. */
export function lieStep(lie: number, snow: number, frozen: boolean, rain: number, dt: number): number {
  const fall = Math.min(1, Math.max(0, snow) * 1.4);
  const rising = fall > 0.03;
  if (rising && fall <= lie) return lie;
  const to = rising ? fall : 0;
  const tau = rising ? SETTLE_S : rain > 0.05 ? WASH_S : frozen ? FROST_S : THAW_S;
  return lie + (to - lie) * (1 - Math.exp(-Math.max(0, dt) / tau));
}

/** A cheap repeatable 0..1 for drop `k`, stream `n`. */
function h01(k: number, n: number): number {
  const v = Math.sin(k * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * One batched, camera-following precipitation layer: a single draw call whichever kind is falling.
 * It only draws; the rules live in systems/weather.ts. Drops keep their place in the world while the
 * camera moves through them (each one wraps inside a box around the camera), fall at their own speed,
 * and lean with the wind. `amount` thins the layer by drawing fewer of them.
 */
export class WeatherScaffold {
  readonly root = tag(new THREE.Group(), "fx");
  private readonly rain: THREE.LineSegments;
  private readonly snow: THREE.Points;
  /** leaves and pollen on the wind, in the lands that have living woods */
  readonly leaves: DriftLayer;
  private kind: WeatherKind = "clear";
  private amount = 1;
  private wind = 0;
  private fall = 0;
  private drift = 0;
  /** ground mist under the open sky, or -1 where the weather does not reach the ground (roofed, menus, fixed air) */
  private mist = -1;
  private wet = 0;
  private lie = 0;
  /** it is freezing out: what would fall is snow, falling or not */
  private frozen = false;
  private wetAt = -1;
  private wetX = Infinity;
  private readonly rainN: number;
  private readonly snowN: number;
  private readonly rainPos: Float32Array;
  private readonly snowPos: Float32Array;
  private readonly rainOpacity: number;

  constructor(quality: string) {
    // WEATHER-01: was 96/160/240 streaks, which read as a few scratches on the lens rather than as rain
    this.rainN = quality === "low" ? 260 : quality === "medium" ? 520 : 900;
    this.snowN = Math.floor(this.rainN * 0.8);
    this.rainOpacity = quality === "low" ? 0.26 : 0.34;
    this.rainPos = new Float32Array(this.rainN * 6);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = tag(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xb9d3e5, transparent: true, opacity: this.rainOpacity, depthWrite: false, fog: false })), "fx");
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.root.add(this.rain);
    this.snowPos = new Float32Array(this.snowN * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(this.snowPos, 3));
    this.snow = tag(new THREE.Points(sg, flakeMaterial(quality === "low" ? 0.16 : 0.2)), "fx");
    this.snow.frustumCulled = false;
    this.snow.visible = false;
    this.root.add(this.snow);
    this.leaves = new DriftLayer(quality);
    this.root.add(this.leaves.points);
  }

  /**
   * `amount` 0..1 is how much of the layer falls; `wind` 0..1 leans it. `mist` is the ground mist under an open
   * sky (0..1); leave it at -1 where the sky does not reach the ground, which then stays dry.
   */
  setWeather(kind: WeatherKind, amount = 1, wind = 0, mist = -1) {
    this.mist = Math.min(1, mist);
    this.frozen = kind === "snow";
    const a = Math.min(1, Math.max(0, amount));
    this.kind = a < 0.02 ? "clear" : kind;
    this.amount = a;
    this.wind = Math.min(1, Math.max(0, wind));
    this.rain.visible = this.kind === "rain";
    this.snow.visible = this.kind === "snow";
    if (this.kind === "rain") {
      this.rain.geometry.setDrawRange(0, Math.max(2, Math.floor(this.rainN * a) * 2));
      (this.rain.material as THREE.LineBasicMaterial).opacity = this.rainOpacity * (0.75 + 0.25 * a);
    } else if (this.kind === "snow") {
      this.snow.geometry.setDrawRange(0, Math.max(1, Math.floor(this.snowN * a)));
    }
  }

  /** how many drops or flakes are drawn this frame (0 when the sky is dry) */
  drawn(): number {
    return this.kind === "rain" ? Math.floor(this.rainN * this.amount) : this.kind === "snow" ? Math.floor(this.snowN * this.amount) : 0;
  }

  /** The ground's side of the weather: wetness with a memory, rings while it rains, mist. See engine/ground.ts. */
  private soak(center: THREE.Vector3, time: number) {
    const rain = this.mist >= 0 && this.kind === "rain" ? this.amount : 0;
    // wall time, not the frame step: a slow device's ground is as wet as a fast one's
    const snow = this.mist >= 0 && this.kind === "snow" ? this.amount : 0;
    let dt = this.wetAt < 0 ? 0 : Math.min(1, Math.max(0, time - this.wetAt));
    this.wetAt = time;
    // lands lie thousands of metres apart: a new one is as wet as its own sky, not as the last one's
    if (Math.abs(center.x - this.wetX) > 300) { this.wet = rain > 0.05 ? Math.min(1, rain * 1.5) : 0; this.lie = lieStep(0, snow, this.frozen, rain, 1e6); dt = 0; }
    this.wetX = center.x;
    this.wet = soakStep(this.wet, rain, dt);
    const open = this.mist >= 0;
    this.lie = lieStep(this.lie, snow, this.frozen, rain, dt);
    // a thaw leaves the earth running with meltwater
    if (!this.frozen && this.lie > 0.05) this.wet = Math.max(this.wet, Math.min(0.75, this.lie));
    GROUND_SKY.uGrSnow.value = open && this.lie > 0.01 ? this.lie : 0;
    snowTracks.follow(center.x, center.z);
    // wet earth takes prints too (engine/ground.ts draws them in the mud): the same map, pressed by the same walkers
    const soft = open && this.wet > MUD_SOFT ? 0.06 : 0;
    snowTracks.age(dt, Math.max(GROUND_SKY.uGrSnow.value, soft), snow > 0.02, this.frozen, rain);
    GROUND_SKY.uGrWet.value = open && this.wet > 0.01 ? this.wet : 0;
    // a thaw drips: the odd ring on the meltwater though nothing is falling
    const drip = open && !this.frozen && this.lie > 0.05 ? DRIP : 0;
    GROUND_SKY.uGrRain.value = Math.max(rain, drip);
    GROUND_SKY.uGrMist.value = open ? Math.min(1, Math.max(0, (this.mist - 0.08) * 1.35)) : 0;
    GROUND_SKY.uGrTime.value = time % 3600;
    const d = GROUND_SKY.uGrDrift.value;
    d.x = (d.x + dt * (0.35 + this.wind * 1.6)) % 2048;
    d.y = (d.y + dt * (0.14 + this.wind * 0.5)) % 2048;
  }

  update(dt: number, center: THREE.Vector3, time: number) {
    this.soak(center, time);
    this.leaves.update(Math.min(0.1, Math.max(0, dt)), center, this.kind === "snow");
    if (this.kind === "clear") return;
    const d = Math.min(0.1, Math.max(0, dt));
    const W = 26, H = 16;
    if (this.kind === "rain") {
      const p = this.rainPos;
      const speed = 17 + this.wind * 7;
      this.fall = (this.fall + d * speed) % 4096;
      this.drift = (this.drift + d * this.wind * 9) % 4096;
      // the streak points along the drop's travel: straight down in still air, raked by a gale
      const lx = -(0.06 + this.wind * 0.62), lz = -(0.03 + this.wind * 0.2);
      const n = Math.floor(this.rainN * this.amount);
      for (let k = 0; k < n; k++) {
        const i = k * 6;
        const s = 0.8 + h01(k, 3) * 0.5;
        let x = (h01(k, 1) * W - this.drift * s - center.x) % W; if (x < 0) x += W;
        let z = (h01(k, 2) * W - this.drift * 0.32 * s - center.z) % W; if (z < 0) z += W;
        let y = (h01(k, 4) * H - this.fall * s - center.y) % H; if (y < 0) y += H;
        const len = 0.7 + h01(k, 5) * 0.6;
        p[i] = center.x + x - W / 2; p[i + 1] = center.y + y - H * 0.4; p[i + 2] = center.z + z - W / 2;
        p[i + 3] = p[i] + lx * len; p[i + 4] = p[i + 1] - len; p[i + 5] = p[i + 2] + lz * len;
      }
      (this.rain.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    } else {
      const p = this.snowPos;
      this.fall = (this.fall + d * 1.5) % 4096;
      this.drift = (this.drift + d * this.wind * 3.5) % 4096;
      const n = Math.floor(this.snowN * this.amount);
      for (let k = 0; k < n; k++) {
        const i = k * 3;
        const s = 0.7 + h01(k, 3) * 0.6;
        let x = (h01(k, 1) * W - this.drift * s - center.x) % W; if (x < 0) x += W;
        let z = (h01(k, 2) * W - center.z) % W; if (z < 0) z += W;
        let y = (h01(k, 4) * H - this.fall * s - center.y) % H; if (y < 0) y += H;
        p[i] = center.x + x - W / 2 + Math.sin(time * 0.7 + k) * 0.5;
        p[i + 1] = center.y + y - H * 0.4;
        p[i + 2] = center.z + z - W / 2 + Math.cos(time * 0.5 + k * 1.7) * 0.4;
      }
      (this.snow.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}
