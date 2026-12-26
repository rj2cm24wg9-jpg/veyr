import * as THREE from "three";
import { Falling, FALLING } from "../look/falling.ts";
import { Lightning } from "../look/lightning.ts";
import { Roofs } from "../look/roofs.ts";
import { POOL_RAIN } from "../look/water.ts";
import { installWeathered, SKY_NOW, tellGround } from "../look/weathered.ts";
import { DriftLayer } from "./drift.ts";
import type { Quality } from "./gfx.ts";
import { GROUND_SKY } from "./ground.ts";
import { snowTracks } from "./snowtracks.ts";

export { FLAKE_MAX, flakeSprite } from "../look/flake.ts";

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

/** How deep the snow lies after `dt` seconds (0..1): it builds while it falls and keeps as long as it freezes. */
export function lieStep(lie: number, snow: number, frozen: boolean, rain: number, dt: number): number {
  const fall = Math.min(1, Math.max(0, snow) * 1.4);
  const rising = fall > 0.03;
  if (rising && fall <= lie) return lie;
  const to = rising ? fall : 0;
  const tau = rising ? SETTLE_S : rain > 0.05 ? WASH_S : frozen ? FROST_S : THAW_S;
  return lie + (to - lie) * (1 - Math.exp(-Math.max(0, dt) / tau));
}

/** What the frame knows that the weather layer needs, when there is a picture to draw. */
export type WeatherFrame = { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera; quality: Quality; /** the last stroke's glow, 1 as it lands */ glow: number };

/**
 * One batched, camera-following precipitation layer, and the one place that tells the world how wet, how white and how
 * lit by lightning it is. It only draws; the rules live in systems/weather.ts. The drops themselves are in look/falling.ts:
 * they keep their place in the world while the camera moves through them, fall at their own speed, and lean with the wind.
 * `amount` thins the layer by drawing fewer of them.
 */
export class WeatherScaffold {
  readonly root: THREE.Group;
  private readonly falling: Falling;
  private readonly bolts: Lightning;
  private readonly roofs = new Roofs();
  /** leaves and pollen on the wind, in the lands that have living woods */
  readonly leaves: DriftLayer;
  private tier: Quality;
  private kind: WeatherKind = "clear";
  private amount = 1;
  private wind = 0;
  /** ground mist under the open sky, or -1 where the weather does not reach the ground (roofed, menus, fixed air) */
  private mist = -1;
  private wet = 0;
  private lie = 0;
  /** it is freezing out: what would fall is snow, falling or not */
  private frozen = false;
  private wetAt = -1;
  private wetX = Infinity;
  private readonly ahead = new THREE.Vector3();

  constructor(quality: string) {
    installWeathered();
    this.tier = quality in FALLING ? (quality as Quality) : "high";
    this.falling = new Falling(this.tier);
    this.bolts = new Lightning(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    this.leaves = new DriftLayer(quality);
    this.root = this.falling.root;
    this.root.add(this.bolts.mesh, this.leaves.points);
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
  }

  /** how many drops or flakes are drawn this frame (0 when the sky is dry) */
  drawn(): number {
    return this.falling.count(this.kind, this.amount);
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

  /** Everything else under the sky: the same wetness and snow, for stone, wood, thatch, leaves and people. */
  private tell(time: number) {
    SKY_NOW[0] = GROUND_SKY.uGrWet.value;
    SKY_NOW[1] = GROUND_SKY.uGrSnow.value;
    SKY_NOW[2] = POOL_RAIN.value = this.mist >= 0 && this.kind === "rain" ? this.amount : 0;
    SKY_NOW[3] = time % 3600;
    SKY_NOW[13] = this.wind;
    tellGround();
  }

  update(dt: number, center: THREE.Vector3, time: number, frame?: WeatherFrame) {
    this.soak(center, time);
    const d = Math.min(0.1, Math.max(0, dt)), open = this.mist >= 0;
    this.leaves.update(d, center, this.kind === "snow");
    if (frame && frame.quality !== this.tier) {
      this.tier = frame.quality;
      this.falling.retier(frame.quality);
    }
    this.bolts.update(d, frame?.glow ?? 0, center, frame?.camera);
    const soaked = GROUND_SKY.uGrWet.value, white = GROUND_SKY.uGrSnow.value;
    if (frame) {
      frame.camera.getWorldDirection(this.ahead);
      if (this.tier !== "low" && (this.kind !== "clear" || soaked > 0.05 || white > 0.05)) this.roofs.look(frame.renderer, frame.scene, center, time);
      else this.roofs.rest();
    }
    // a storm's shelf comes up as it gathers: heavy rain and a gale together
    const storm = open && this.kind === "rain" ? Math.min(1, Math.max(0, (this.amount - 0.72) * 6)) * Math.min(1, Math.max(0, (this.wind - 0.45) * 4)) : 0;
    this.falling.shelf.value += (storm - this.falling.shelf.value) * (1 - Math.exp(-d / 3));
    this.tell(time);
    const reach = 7 / (Math.hypot(this.ahead.x, this.ahead.z) || 1);
    this.falling.update(d, center, { x: center.x + this.ahead.x * reach, z: center.z + this.ahead.z * reach }, time, this.kind, this.amount, this.wind, soaked, open);
  }
}
