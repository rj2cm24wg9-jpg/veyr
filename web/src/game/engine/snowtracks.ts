import * as THREE from "three";

/**
 * Footprints in lying snow. A small one-channel map of the ground around the camera, stamped on the CPU and read by
 * the terrain shader (engine/ground.ts): no geometry and no draw calls. Only a picture, never saved or sent.
 * The map wraps (world metres modulo SPAN), so walking on only has to wipe the strip that comes into view.
 */
export const N = 256;
export const SPAN = 32;
const CELL = SPAN / N;

/** Seconds for a full-depth print to go: in a hard frost, under falling snow, in a thaw, in rain. */
export const LASTS = { frost: 150, falling: 55, thaw: 30, rain: 10 };
/** Metres between one foot and the next, and each foot's distance from the line walked. */
const STRIDE = 0.6, APART = 0.13;
/** Half length and half width of a print, metres (generous: it has to read at a phone's camera distance). */
const LONG = 0.28, WIDE = 0.18;
/** Further than this between two looks is a door or a fast travel, not a step. */
const LEAP = 2.5;

type Gait = { x: number; z: number; left: boolean };

export class SnowTracks {
  readonly data = new Uint8Array(N * N);
  readonly texture = new THREE.DataTexture(this.data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  /** the world point the map is centred on */
  readonly at = new THREE.Vector2();
  private readonly gait = new Map<string, Gait>();
  private cx = 0;
  private cz = 0;
  private lying = false;
  private printed = false;
  private owed = 0;

  constructor() {
    this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
  }

  private clear() {
    this.gait.clear();
    this.owed = 0;
    if (!this.printed) return;
    this.data.fill(0);
    this.printed = false;
    this.texture.needsUpdate = true;
  }

  /** Keeps the map centred on (x, z), wiping whatever wraps round to the far side. */
  follow(x: number, z: number) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    const dx = cx - this.cx, dz = cz - this.cz;
    this.at.set(x, z);
    this.cx = cx;
    this.cz = cz;
    if ((!dx && !dz) || !this.printed) return;
    if (Math.abs(dx) >= N || Math.abs(dz) >= N) return this.clear();
    const wrap = (v: number) => ((v % N) + N) % N;
    for (let k = 0; k < Math.abs(dx); k++) {
      const i = wrap(dx > 0 ? cx + N / 2 - 1 - k : cx - N / 2 + k);
      for (let j = 0; j < N; j++) this.data[j * N + i] = 0;
    }
    for (let k = 0; k < Math.abs(dz); k++) {
      const j = wrap(dz > 0 ? cz + N / 2 - 1 - k : cz - N / 2 + k);
      this.data.fill(0, j * N, (j + 1) * N);
    }
    this.texture.needsUpdate = true;
  }

  /** Wears the prints down by `dt` seconds of this sky. `lie` is how deep the snow is (0..1). */
  age(dt: number, lie: number, falling: boolean, frozen: boolean, rain: number) {
    this.lying = lie > 0.05;
    if (!this.lying) return this.clear();
    if (!this.printed) return;
    const lasts = rain > 0.05 ? LASTS.rain : falling ? LASTS.falling : frozen ? LASTS.frost : LASTS.thaw;
    this.owed += (Math.max(0, dt) * 255) / lasts;
    // a few times a minute's worth of steps, not every frame: the whole map is walked and uploaded again
    if (this.owed < 8) return;
    const worn = Math.floor(this.owed);
    this.owed -= worn;
    let left = false;
    for (let i = 0; i < this.data.length; i++) {
      const v = this.data[i];
      if (!v) continue;
      this.data[i] = v > worn ? v - worn : 0;
      left ||= v > worn;
    }
    this.printed = left;
    this.texture.needsUpdate = true;
  }

  /** Someone called `id` is standing on the ground at (x, z): presses a print each time they have gone a stride. */
  walk(id: string, x: number, z: number) {
    if (!this.lying || Math.abs(x - this.at.x) > SPAN / 2 - 1 || Math.abs(z - this.at.y) > SPAN / 2 - 1) return;
    const g = this.gait.get(id);
    const dx = g ? x - g.x : 0, dz = g ? z - g.z : 0, d = Math.hypot(dx, dz);
    if (!g || d > LEAP) return void this.gait.set(id, { x, z, left: false });
    if (d < STRIDE) return;
    const ux = dx / d, uz = dz / d, side = g.left ? APART : -APART;
    this.press(x - uz * side, z + ux * side, ux, uz);
    g.x = x;
    g.z = z;
    g.left = !g.left;
  }

  private press(x: number, z: number, ux: number, uz: number) {
    const r = Math.ceil(LONG / CELL);
    const ci = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let b = cz - r; b <= cz + r; b++)
      for (let a = ci - r; a <= ci + r; a++) {
        const px = (a + 0.5) * CELL - x, pz = (b + 0.5) * CELL - z;
        const e = Math.hypot((px * ux + pz * uz) / LONG, (pz * ux - px * uz) / WIDE);
        const v = Math.round(255 * Math.min(1, Math.max(0, (1.35 - e) / 0.5)));
        const at = (((b % N) + N) % N) * N + (((a % N) + N) % N);
        if (v > this.data[at]) this.data[at] = v;
      }
    this.printed = true;
    this.texture.needsUpdate = true;
  }

  /** how deep the print at a world point is, 0..1 (tests and the harness) */
  depth(x: number, z: number) {
    const i = ((Math.floor(x / CELL) % N) + N) % N, j = ((Math.floor(z / CELL) % N) + N) % N;
    return this.data[j * N + i] / 255;
  }
}

export const snowTracks = new SnowTracks();
