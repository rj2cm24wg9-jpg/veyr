import { Color, InstancedMesh, MeshLambertMaterial, Object3D } from "three";
import { reading, STAKE_LIMIT, type Bearing, type Stake } from "./prospect.ts";
import { STAKE_MESHES } from "./stake-meshes.ts";
import { unpack } from "./stations.ts";

/** Turns the pennant, which flies along +x, to a quarter of the map (north is +z). */
const YAW: Record<Bearing, number> = { east: 0, north: -Math.PI / 2, west: Math.PI, south: Math.PI / 2, below: 0 };
const NEAR = new Color(0xf0b03c), FAR = new Color(0xb5583a), FOUND = new Color(0x84a050);
const PIVOT = 1.27;
const SETTLE = 1.6;

/**
 * The sounding stakes. A pennant points where the ore lies: amber when near, rust when far, hanging straight down when
 * it is underfoot, moss green and flown upright once that ore has been found. Silent ground leaves the stake bare.
 * Two draws while any stake stands, none otherwise.
 */
export function createStakeView(floorAt: (x: number, z: number) => number) {
  const root = new Object3D();
  root.name = "sounding-stakes";
  const material = new MeshLambertMaterial({ vertexColors: true });
  const poles = new InstancedMesh(unpack(STAKE_MESHES.stake), material, STAKE_LIMIT);
  const flags = new InstancedMesh(unpack(STAKE_MESHES.pennant).translate(0, -PIVOT, 0), material, STAKE_LIMIT);
  root.add(poles, flags);
  root.visible = false;
  let flown: { yaw: number; pitch: number; x: number; y: number; z: number; swing: number }[] = [];
  let t = 0;
  const at = new Object3D(), flag = new Object3D();
  at.add(flag);
  function fly() {
    flown.forEach((f, i) => {
      // a fresh stake's pennant hunts round before it settles on its answer
      const hunt = (f.swing / SETTLE) ** 2;
      at.position.set(f.x, f.y + PIVOT, f.z);
      at.rotation.set(0, f.yaw + hunt * 9 + Math.sin(t * 1.7 + i * 2) * 0.05, 0);
      flag.rotation.z = f.pitch * (1 - hunt);
      flag.position.set(Math.abs(Math.sin(flag.rotation.z)) * 0.08, 0, 0);
      flag.updateMatrix();
      at.updateMatrix();
      flags.setMatrixAt(i, flag.matrix.premultiply(at.matrix));
    });
    flags.instanceMatrix.needsUpdate = true;
  }
  return {
    root,
    /** `fresh` has just been hammered in: its pennant swings before it settles. */
    show(stakes: readonly Stake[], found: (s: Stake) => boolean, fresh?: Stake) {
      const pole = new Object3D();
      flown = [];
      stakes.forEach((s, i) => {
        const y = floorAt(s.x, s.z), r = reading(s);
        pole.position.set(s.x, y, s.z);
        pole.rotation.y = s.x * 7 + s.z * 3;
        pole.updateMatrix();
        poles.setMatrixAt(i, pole.matrix);
        if (!r) return;
        const done = found(s);
        flags.setColorAt(flown.length, done ? FOUND : r.near ? NEAR : FAR);
        flown.push({ x: s.x, y, z: s.z, yaw: YAW[r.bearing], pitch: done ? Math.PI / 2 : r.bearing === "below" ? -Math.PI / 2 : 0, swing: fresh && fresh.x === s.x && fresh.z === s.z ? SETTLE : 0 });
      });
      poles.count = stakes.length;
      flags.count = flown.length;
      flags.visible = flown.length > 0;
      root.visible = stakes.length > 0;
      poles.instanceMatrix.needsUpdate = true;
      if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
      fly();
      poles.computeBoundingSphere();
      flags.computeBoundingSphere();
    },
    update(dt: number) {
      if (!flown.length) return;
      t += dt;
      for (const f of flown) f.swing = Math.max(0, f.swing - dt);
      fly();
    },
    dispose() {
      root.removeFromParent();
      poles.geometry.dispose();
      flags.geometry.dispose();
      poles.dispose();
      flags.dispose();
      material.dispose();
    },
  };
}
