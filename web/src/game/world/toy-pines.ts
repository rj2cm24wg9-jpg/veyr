import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tag } from "../engine/tag";
import { AFTER, AGAIN, NOTES, REST, SONG_LINES, atGate, lean, loud, pines, sung, type Pine } from "../systems/gateSong";
import type { Colliders } from "./collide";
import { partsOf } from "./lantern-row";

/**
 * The toy pines of the castle hill, and the gate's three notes that they lean to (systems/gateSong.ts). One draw for all of them:
 * they are one mesh, with the bent shape as its morph target.
 */
const MODEL = "/models/over_prop_toypines_a.glb", SIGHT = 120, TALL = 8.6, SUNK = 0.55, BEND = 1.05;

/** the game's own bell, lent by the onward road, which is given it */
export const voice: { bell: ((vol: number, base: number) => void) | null } = { bell: null };

/** One tree where it stands, and as far over as it goes: bent along its height, the foot staying where it is. */
function stand(geo: THREE.BufferGeometry, p: Pine, y: number): THREE.BufferGeometry {
  const g = (geo.index ? geo.toNonIndexed() : geo.clone()).rotateY(p.yaw), pos = g.attributes.position, bent = new Float32Array(pos.count * 3);
  const sx = Math.sin(p.to), sz = Math.cos(p.to);
  for (let i = 0; i < pos.count; i++) {
    const h = Math.max(0, pos.getY(i) - SUNK), a = (BEND * h) / TALL, r = TALL / BEND, x = pos.getX(i), z = pos.getZ(i);
    // along the lean, and across it
    const f = x * sx + z * sz, s = x * sz - z * sx, nf = r * (1 - Math.cos(a)) + f * Math.cos(a), ny = Math.min(pos.getY(i), SUNK) + r * Math.sin(a) - f * Math.sin(a);
    bent.set([(nf * sx + s * sz) * p.size + p.x, ny * p.size + y, (nf * sz - s * sx) * p.size + p.z], i * 3);
  }
  g.scale(p.size, p.size, p.size).translate(p.x, y, p.z);
  g.setAttribute("bent", new THREE.BufferAttribute(bent, 3));
  return g;
}

export class ToyPines {
  readonly at: Pine[];
  private mesh: THREE.Mesh | null = null;
  private asked = false;
  /** how far over they are now; seconds into a singing, and since the last began; notes sounded */
  private over = 0;
  private song: number | null = null;
  private quiet = 0;
  private notes = 0;
  private told = { hill: false, gate: false };
  private t = 0;

  constructor(private parent: THREE.Object3D, private flat: THREE.Material, private groundAt: (x: number, z: number) => number, col: Colliders, open: (x: number, z: number) => boolean, posts: { x: number; z: number }[], private say: (words: string) => void) {
    this.at = pines(open, posts);
    for (const p of this.at) col.circle(p.x, p.z, 0.42 * p.size);
  }

  leave() { this.song = null; this.quiet = 0; this.over = 0; this.told = { hill: false, gate: false }; }

  private build() {
    this.asked = true;
    void partsOf(MODEL).then((parts) => {
      const kinds = [parts.get("one-frame")!, parts.get("many-frame")!];
      const geo = mergeGeometries(this.at.map((p) => stand(kinds[p.kind], p, this.groundAt(p.x, p.z) - SUNK * p.size)));
      geo.morphAttributes.position = [geo.attributes.bent as THREE.BufferAttribute];
      geo.deleteAttribute("bent");
      const m = (this.mesh = new THREE.Mesh(geo, this.flat));
      m.name = "toy-pines";
      m.castShadow = m.receiveShadow = true;
      this.parent.add(tag(m, "prop", "over"));
    }).catch((e) => console.warn("veyrmarch: the toy pines failed to load", e));
  }

  /** `caught`: the lanterns down the hill have all caught; `first`: the first look at this world */
  update(dt: number, now: { inside: boolean; lit: boolean; green: boolean; here: boolean; free: boolean; fight: boolean; still: boolean; caught: boolean; first: boolean; x: number; z: number }) {
    if (!now.inside) return this.leave();
    this.t += dt;
    const calls = now.lit && !now.green, near = now.here && this.at.some((p) => Math.hypot(p.x - now.x, p.z - now.z) < SIGHT);
    if (near && !this.asked) this.build();
    const vol = calls && now.here && !now.fight ? loud(now.x, now.z) : 0, gate = atGate(now.x, now.z);
    // on the hill the lanterns catch first, and what is said of them is read
    if (this.song === null) {
      this.quiet = vol && now.free && (gate || now.caught) ? this.quiet + dt : Math.min(this.quiet, AGAIN - AFTER);
      if (vol && this.quiet > (this.notes && this.told[gate ? "gate" : "hill"] ? AGAIN : AFTER)) {
        this.song = 0;
        this.ring(0, vol);
        const where = gate ? "gate" : "hill";
        if (!this.told[where]) { this.told[where] = true; this.say(SONG_LINES[where]); }
      }
    } else {
      const was = sung(this.song);
      this.song += dt;
      if (!vol) { this.song = null; this.quiet = 0; }
      else {
        for (let i = was; i < sung(this.song); i++) this.ring(i, vol);
        if (this.song > AGAIN / 2) { this.song = null; this.quiet = AGAIN / 2; }
      }
    }
    const want = calls ? (now.still ? REST : now.caught ? lean(this.song) : 0) : 0;
    this.over = now.first || now.still ? want : this.over + (want - this.over) * (1 - Math.exp(-dt * (want > this.over ? 5 : 1.3)));
    if (!this.mesh) return;
    this.mesh.visible = near;
    this.mesh.morphTargetInfluences![0] = this.over + (now.still ? 0 : Math.sin(this.t * 1.1) * 0.018);
  }

  /** how strongly the notes are sounding, 0..1 */
  get hum() { return this.song === null ? 0 : Math.max(0, (lean(this.song) - REST) / (1 - REST)); }

  private ring(i: number, vol: number) { this.notes++; voice.bell?.(vol, NOTES[i]); }

  state = () => ({ n: this.at.length, at: this.at.map(({ x, z, to }) => ({ x, z, to })), shown: !!this.mesh?.visible, lean: this.over, singing: this.song !== null, notes: this.notes, tris: (this.mesh?.geometry.attributes.position.count ?? 0) / 3 });
}
