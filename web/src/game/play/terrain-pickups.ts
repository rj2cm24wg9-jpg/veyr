import * as THREE from "three";
import type { Exchange, GroundJson } from "../../net/exchange.ts";

type Ground = GroundJson & { freeAt: number; expiresAt: number; marker: THREE.Mesh };

export class TerrainPickups {
  private gem: THREE.BufferGeometry = new THREE.OctahedronGeometry(0.28);
  private heap: THREE.BufferGeometry | null = null;
  private heaps = false;
  private material = new THREE.MeshBasicMaterial({ color: 0xffbd68 });
  private drops = new Map<string, Ground>();
  private exchange: Pick<Exchange, "ground" | "pickup"> | null = null;
  private root: THREE.Object3D | null = null;
  private generation = 0;
  private revision = 0;
  private nextPoll = 0;
  private polling = false;
  private claiming = false;

  bind(exchange: Pick<Exchange, "ground" | "pickup"> | null, root: THREE.Object3D | null, heaps = false) {
    if (exchange === this.exchange && root === this.root) return;
    for (const drop of this.drops.values()) drop.marker.removeFromParent();
    this.drops.clear();
    this.exchange = exchange;
    this.root = root;
    this.heaps = heaps;
    this.dress();
    this.generation++;
    this.nextPoll = 0;
    this.polling = this.claiming = false;
  }

  /** The heap of spoil, once its model has loaded: worn where the ground can be dug, and nowhere else. */
  setHeap(geometry: THREE.BufferGeometry) {
    this.heap?.dispose();
    this.heap = geometry.translate(0, -0.35, 0); // markers sit 0.35 up; the heap sits on the floor
    this.dress();
  }
  private get geometry() { return (this.heaps && this.heap) || this.gem; }
  private dress() {
    this.material.color.set(this.geometry === this.gem ? 0xffbd68 : 0x8a6a48);
    for (const drop of this.drops.values()) drop.marker.geometry = this.geometry;
  }

  refresh() { this.nextPoll = 0; }

  private remove(id: string) {
    this.drops.get(id)?.marker.removeFromParent();
    this.drops.delete(id);
  }

  async poll(zone: string, groundAt: (x: number, z: number, was?: number) => number, now = performance.now(), repeat = true) {
    for (const drop of this.drops.values()) if (drop.expiresAt <= now) this.remove(drop.id);
    const { exchange, root, generation, revision } = this;
    if (!exchange || !root || now < this.nextPoll || this.polling || this.claiming) return;
    this.nextPoll = repeat ? now + 2000 : Infinity;
    this.polling = true;
    try {
      const { ground } = await exchange.ground();
      if (generation !== this.generation || revision !== this.revision) return;
      const seen = new Set<string>();
      for (const drop of ground) {
        if (drop.terrain !== true || drop.zone !== zone || drop.gone_in <= 0) continue;
        seen.add(drop.id);
        // the save keeps no height, so a drop stays at the level where it was first seen, however deep that is
        const known = this.drops.get(drop.id)?.marker, marker = known ?? new THREE.Mesh(this.geometry, this.material);
        marker.position.set(drop.x, groundAt(drop.x, drop.z, known?.position.y) + 0.35, drop.z);
        if (!marker.parent) root.add(marker);
        this.drops.set(drop.id, { ...drop, marker, freeAt: now + drop.free_in * 1000, expiresAt: now + drop.gone_in * 1000 });
      }
      for (const id of this.drops.keys()) if (!seen.has(id)) this.remove(id);
    } catch {
      if (!repeat && generation === this.generation) this.nextPoll = now + 2000;
    } finally {
      if (generation === this.generation) this.polling = false;
    }
  }

  /** What lies within reach. With feet at `y`, not what lies on another level, above or below the rock. */
  nearby(x: number, z: number, now = performance.now(), y?: number) {
    return this.claiming ? [] : [...this.drops.values()].filter((drop) =>
      (drop.mine || drop.freeAt <= now) && drop.expiresAt > now && Math.hypot(drop.x - x, drop.z - z) <= 2.6
      && (y === undefined || Math.abs(drop.marker.position.y - 0.35 - y) < 2.4));
  }

  async claim(id: string, before: () => Promise<void>) {
    const { exchange, generation } = this;
    if (!exchange || this.claiming || !this.drops.has(id)) return;
    this.claiming = true;
    this.revision++;
    try {
      await before();
      if (generation !== this.generation) return;
      const result = await exchange.pickup(id);
      if (generation !== this.generation) return;
      if (result.ok || result.why === "gone") this.remove(id);
      return result;
    } finally {
      if (generation === this.generation) {
        this.claiming = false;
        this.refresh();
      }
    }
  }

  dispose() {
    this.bind(null, null);
    this.gem.dispose();
    this.heap?.dispose();
    this.material.dispose();
  }
}
