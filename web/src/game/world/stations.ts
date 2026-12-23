import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, type Object3D, Vector3 } from "three";
import { STATION_MESHES } from "./station-meshes.ts";

export type FireStation = keyof typeof STATION_MESHES;
export const isFireStation = (kind: string): kind is FireStation => Object.hasOwn(STATION_MESHES, kind);

/** Unpacks what homestead_stations.py wrote: points in mm, triangles, a colour for every corner. Flat-shaded. */
export function unpack(packed: string): BufferGeometry {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const points = view.getUint16(0, true), triangles = view.getUint16(2, true);
  const corners = 4 + points * 6, paint = corners + triangles * 6;
  const position = new Float32Array(triangles * 9), color = new Float32Array(triangles * 9);
  const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  for (let i = 0; i < triangles * 3; i++) {
    const at = 4 + view.getUint16(corners + i * 2, true) * 6;
    for (let k = 0; k < 3; k++) {
      position[i * 3 + k] = view.getInt16(at + k * 2, true) / 1000;
      color[i * 3 + k] = linear(bytes[paint + i * 3 + k] / 255);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(position, 3));
  geo.setAttribute("color", new BufferAttribute(color, 3));
  geo.setAttribute("uv", new BufferAttribute(new Float32Array(triangles * 6), 2));
  geo.computeVertexNormals();
  return geo;
}

export const stationGeometry = (kind: FireStation) => unpack(STATION_MESHES[kind].body);

/** Where the fire shows, where its smoke leaves, in the station's own space (+z is the front). */
const FIRE: Record<FireStation, { mouth: [number, number, number]; vent: [number, number, number] }> = {
  base_furnace: { mouth: [0, 0.4, 0.5], vent: [0, 1.95, -0.04] },
  base_forge: { mouth: [0, 0.95, 0.15], vent: [0, 2.15, -0.1] },
};

/** How long a station stays lit after a craft, and the last stretch in which it dies down. */
export const LIT_SECONDS = 40;
const DYING = 12;
export const heatAt = (left: number) => Math.max(0, Math.min(1, left / DYING));

type Puff = { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life: number; size: number; grow?: number; color: number; a?: number; drag?: number; grav?: number };
type Emitter = { emit: (p: Puff) => void };
type Lit = { kind: FireStation; mesh: Mesh<BufferGeometry, MeshBasicMaterial>; mouth: Vector3; vent: Vector3; yaw: number; left: number; puff: number; made: Map<string, number> };

/**
 * The fires of the homestead's furnace and forge. A craft lights the one it was made at: its coals show, the zone's
 * own light pool takes the mouth as a fire, and embers and smoke leaves the vent until it dies down. Nothing is
 * drawn or updated while every station is cold. The crafting panel covers the world, so the flare, and the word of
 * what was made, wait for the first update after it closes.
 */
export function createStationFires(root: Object3D, dust: Emitter, sparks: Emitter, onFlare: (mouth: Vector3, made: [item: string, count: number][]) => void = () => {}) {
  const lit = new Map<string, Lit>();
  const coals = new Map<FireStation, BufferGeometry>();
  function out(key: string) {
    const s = lit.get(key);
    if (!s) return;
    lit.delete(key);
    s.mesh.removeFromParent();
    s.mesh.material.dispose();
  }
  function flare(s: Lit) {
    const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw);
    for (let i = 0; i < 26; i++) sparks.emit({
      x: s.mouth.x + (Math.random() - 0.5) * 0.3, y: s.mouth.y, z: s.mouth.z + (Math.random() - 0.5) * 0.3,
      vx: dx * (0.4 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.2, vy: 1.2 + Math.random() * 2.2, vz: dz * (0.4 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.2,
      life: 0.6 + Math.random() * 0.7, size: 0.03 + Math.random() * 0.03, color: Math.random() < 0.4 ? 0xffd27a : 0xff8a34, grav: 4, drag: 0.6,
    });
    onFlare(s.mouth, [...s.made]);
    s.made.clear();
  }
  return {
    /** Lights a station, or feeds one already lit, for something made at it. */
    light(key: string, kind: FireStation, at: { x: number; y: number; z: number }, yaw: number, made: string, count: number) {
      let s = lit.get(key);
      if (!s) {
        let geo = coals.get(kind);
        if (!geo) coals.set(kind, geo = unpack(STATION_MESHES[kind].hot));
        const mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true }));
        mesh.name = "station-fire";
        mesh.position.set(at.x, at.y, at.z);
        mesh.rotation.y = yaw;
        root.add(mesh);
        const place = (p: [number, number, number]) => new Vector3(...p).applyAxisAngle(new Vector3(0, 1, 0), yaw).add(mesh.position);
        s = { kind, mesh, mouth: place(FIRE[kind].mouth), vent: place(FIRE[kind].vent), yaw, left: 0, puff: 0, made: new Map() };
        lit.set(key, s);
      }
      s.left = LIT_SECONDS;
      s.made.set(made, (s.made.get(made) ?? 0) + count);
    },
    update(dt: number) {
      for (const [key, s] of lit) {
        if (s.made.size) flare(s);
        s.left -= dt;
        if (s.left <= 0) { out(key); continue; }
        const heat = heatAt(s.left);
        const flicker = 0.9 + Math.sin(s.left * 9) * 0.06 + Math.sin(s.left * 21) * 0.04;
        s.mesh.material.color.setRGB(0.15 + 0.85 * heat * flicker, (0.05 + 0.95 * heat) * flicker, (0.04 + 0.96 * heat) * flicker);
        s.puff -= dt;
        if (s.puff > 0) continue;
        s.puff = 0.28;
        if (Math.random() < heat) sparks.emit({ x: s.mouth.x + (Math.random() - 0.5) * 0.25, y: s.mouth.y, z: s.mouth.z + (Math.random() - 0.5) * 0.12, vx: (Math.random() - 0.5) * 0.5, vy: 0.9 + Math.random() * 0.7, vz: (Math.random() - 0.5) * 0.5, life: 0.7, size: 0.03 + Math.random() * 0.02, color: Math.random() < 0.5 ? 0xff9a40 : 0xe0501c, grav: -0.3, drag: 0.5 });
        dust.emit({ x: s.vent.x + (Math.random() - 0.5) * 0.12, y: s.vent.y, z: s.vent.z + (Math.random() - 0.5) * 0.12, vx: 0.22 + Math.random() * 0.15, vy: 0.9 + Math.random() * 0.3, vz: 0.1, life: 3, size: 0.32, grow: 1.5, color: 0x877f7a, a: 0.2 * heat, drag: 0.2, grav: -0.05 });
      }
    },
    /** Puts out any station that no longer stands (salvaged, or another character's homestead). */
    keep(stands: (key: string) => boolean) {
      for (const key of [...lit.keys()]) if (!stands(key)) out(key);
    },
    /** the lit mouths, for the light pool */
    get mouths() { return [...lit.values()].map((s) => s.mouth); },
    get lit() { return [...lit.keys()]; },
    dispose() {
      for (const key of [...lit.keys()]) out(key);
      for (const geo of coals.values()) geo.dispose();
      coals.clear();
    },
  };
}
