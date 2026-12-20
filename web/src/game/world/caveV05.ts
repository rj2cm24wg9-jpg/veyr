import * as THREE from "three";
import { ORES, SEAM_RESPAWN_SECONDS, mineCenter, mineWidth } from "../data/mining.ts";
import { CHAMBERS, mineFloor } from "./mineLayout.ts";

export const CAVE_V05_BANDS = {
  1: { depth: 1, name: "Upper Gallery", requiredTier: ORES.copper.tier, requiredPickName: "Stone Pick" },
  2: { depth: 2, name: "Deep Seam", requiredTier: ORES.coal.tier, requiredPickName: "Copper Pick" },
} as const;

export type CaveDepth = keyof typeof CAVE_V05_BANDS;
export const CAVE_GATE_Z = CHAMBERS[1].z - 6.5;
export const CAVE_GATE_X = mineCenter(CAVE_GATE_Z);
export const inCaveGate = (z: number) => Math.abs(z - CAVE_GATE_Z) <= 0.85;
export const caveDepthAt = (z: number): CaveDepth => z < CAVE_GATE_Z ? 1 : 2;

export function checkDepthGate(depth: CaveDepth, toolTier: number) {
  const { requiredTier, requiredPickName } = CAVE_V05_BANDS[depth];
  return toolTier >= requiredTier
    ? { allowed: true, requiredTier, requiredPickName } as const
    : { allowed: false, requiredTier, requiredPickName, message: `Equip a ${requiredPickName} or better to break this rock.` } as const;
}

export class CaveRockGate {
  readonly maxHp = 3;
  readonly requiredTier = CAVE_V05_BANDS[2].requiredTier;
  readonly respawnMs = SEAM_RESPAWN_SECONDS * 1000;
  private hitsLeft = this.maxHp;
  private openedAt: number | null = null;

  get hp() { return this.hitsLeft; }
  get depletedAt() { return this.openedAt; }

  canMineGate(toolTier: number) {
    return checkDepthGate(2, toolTier);
  }

  isBlocking(nowMs: number) {
    if (this.openedAt !== null && nowMs - this.openedAt >= this.respawnMs) {
      this.hitsLeft = this.maxHp;
      this.openedAt = null;
    }
    return this.hitsLeft > 0;
  }

  strikeGate(toolTier: number, nowMs: number) {
    if (!this.isBlocking(nowMs)) return { status: "open" } as const;
    const check = this.canMineGate(toolTier);
    if (!check.allowed) return { status: "refused", message: check.message } as const;
    this.hitsLeft = Math.max(0, this.hitsLeft - Math.min(2, 1 + toolTier - this.requiredTier));
    if (this.hitsLeft > 0) return { status: "hit", hp: this.hitsLeft } as const;
    this.openedAt = nowMs;
    return { status: "depleted" } as const;
  }
}

export function buildCaveRockGate(ox: number) {
  const wall = new THREE.BufferGeometry();
  const rock = new THREE.IcosahedronGeometry(1, 0);
  const shape = rock.getAttribute("position");
  const count = shape.count * 5;
  const positions = new Float32Array(count * 3);
  const base = new Float32Array(count * 3);
  const color = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const width = mineWidth(CAVE_GATE_Z) * 2;
  const tint = new THREE.Color();
  const shades = [0x63524f, 0x675a65, 0x514951, 0x78645b];
  for (let i = 0; i < count; i++) {
    const slab = Math.floor(i / shape.count);
    const k = i % shape.count;
    const x = shape.getX(k), y = shape.getY(k), z = shape.getZ(k);
    const tone = Math.floor(k / 3) + slab;
    positions[i * 3] = (slab - 2) * width / 5 + x * width * 0.165 + y * (slab % 2 ? 0.38 : -0.23);
    positions[i * 3 + 1] = 2.12 + y * (slab % 2 ? 2.67 : 2.6);
    positions[i * 3 + 2] = z * (0.75 + 0.15 * (slab % 2)) + x * (slab % 2 ? 0.3 : -0.26);
    tint.setHex(shades[tone % shades.length]).multiplyScalar(0.58 + (y + 1) * 0.22);
    base.set([tint.r, tint.g, tint.b], i * 3);
  }
  rock.dispose();
  wall.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  wall.setAttribute("color", color);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(wall, material);
  mesh.name = "cave-v05-rock-gate";
  mesh.position.set(ox + CAVE_GATE_X, mineFloor(CAVE_GATE_X, CAVE_GATE_Z), CAVE_GATE_Z);

  let shown = -1;
  const sync = (hp: number, maxHp: number, blocking: boolean) => {
    mesh.visible = blocking;
    if (!blocking || hp === shown) return;
    shown = hp;
    const damage = maxHp - hp;
    mesh.scale.y = 1 - damage * 0.105;
    for (let i = 0; i < count; i++) {
      const face = Math.floor(i / 3);
      const fissure = face % 20 === 8 || face % 20 === 13 ? 1 : face % 20 === 9 || face % 20 === 12 ? 2 : Infinity;
      const shade = damage >= fissure ? 0.14 : 1;
      color.setXYZ(i, base[i * 3] * shade, base[i * 3 + 1] * shade, base[i * 3 + 2] * shade);
    }
    color.needsUpdate = true;
  };
  return { mesh, sync };
}
