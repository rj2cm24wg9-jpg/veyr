import * as THREE from "three";
import { tag } from "./tag";

/** Cheap, data-only atmosphere knobs. Weather uses these hooks in Batch 4; simulation arrives in Batch 7. */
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
  waste: { fog: 0.016, fogMix: 0.72, shafts: 0.2, haze: 0.14, weatherTint: 0xe6e1d9 },
};

export type WeatherKind = "clear" | "rain" | "snow";

/** One batched, camera-following particle layer. It deliberately has no weather rules or gameplay effects. */
export class WeatherScaffold {
  readonly root = tag(new THREE.Group(), "fx");
  private readonly rain: THREE.LineSegments;
  private readonly snow: THREE.Points;
  private kind: WeatherKind = "clear";
  private readonly rainPos: Float32Array;
  private readonly snowPos: Float32Array;

  constructor(private readonly quality: string) {
    const n = quality === "low" ? 96 : quality === "medium" ? 160 : 240;
    this.rainPos = new Float32Array(n * 6);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = tag(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xb9d3e5, transparent: true, opacity: quality === "low" ? 0.22 : 0.32, depthWrite: false, fog: false })), "fx");
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.root.add(this.rain);
    this.snowPos = new Float32Array(Math.floor(n * 1.35) * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(this.snowPos, 3));
    this.snow = tag(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xf2f5ed, size: quality === "low" ? 0.16 : 0.2, transparent: true, opacity: 0.7, depthWrite: false, fog: false })), "fx");
    this.snow.frustumCulled = false;
    this.snow.visible = false;
    this.root.add(this.snow);
  }

  setWeather(kind: WeatherKind) {
    this.kind = kind;
    this.rain.visible = kind === "rain";
    this.snow.visible = kind === "snow";
  }

  update(dt: number, center: THREE.Vector3, time: number) {
    if (this.kind === "clear") return;
    if (this.kind === "rain") {
      const p = this.rainPos;
      for (let i = 0; i < p.length; i += 6) {
        const k = i / 6;
        const x = ((k * 17.31 + Math.floor(time * 7.0) * 0.37) % 24) - 12;
        const z = ((k * 29.17 + Math.floor(time * 5.0) * 0.23) % 24) - 12;
        const y = 12 - ((time * 18 + k * 2.7) % 14);
        p[i] = center.x + x; p[i + 1] = center.y + y; p[i + 2] = center.z + z;
        p[i + 3] = p[i] - 0.18; p[i + 4] = p[i + 1] - 1.15; p[i + 5] = p[i + 2] - 0.08;
      }
      (this.rain.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    } else {
      const p = this.snowPos;
      for (let i = 0; i < p.length; i += 3) {
        const k = i / 3;
        p[i] = center.x + ((k * 13.7) % 24) - 12 + Math.sin(time * 0.7 + k) * 0.8;
        p[i + 1] = center.y + 10 - ((time * 1.6 + k * 0.23) % 12);
        p[i + 2] = center.z + ((k * 19.1) % 24) - 12;
      }
      (this.snow.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    }
    void dt;
  }
}
