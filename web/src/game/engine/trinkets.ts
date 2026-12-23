import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** What is worn in the trinket slot, as others see it: the ring, the two amulets and Elspeth's bell. */
export type TrinketLook = "ring" | "sapphire" | "ruby" | "bell";

export const GEM: Record<Exclude<TrinketLook, "bell">, number> = { ring: 0x9a5ad8, sapphire: 0x3f74e0, ruby: 0xd03428 };
/** the band or chain is the bar each is forged from: bronze, silver, gold */
export const SETTING: Record<TrinketLook, number> = { ring: 0xc98a45, sapphire: 0xd5dbe4, ruby: 0xe2b23c, bell: 0xc79a3a };

export type TrinketPart = { bone: "chest" | "handR" | "hips"; geo: THREE.BufferGeometry; color: number; metal: boolean };

/**
 * The pieces in their bone's frame, a touch larger than life so they read on a phone.
 * `plate`: a chest piece is worn, so the amulet lies further out to clear it; `fitted`: that piece is the slim
 * iron cuirass, so it lies closer in.
 */
export function trinketParts(kind: TrinketLook, plate: boolean, fitted = false): TrinketPart[] {
  const metal = SETTING[kind];
  if (kind === "bell") {
    const cup = new THREE.CylinderGeometry(0.02, 0.045, 0.07, 8).translate(0.12, -0.09, 0.085);
    const cord = new THREE.CylinderGeometry(0.006, 0.006, 0.09, 4).translate(0.12, -0.02, 0.085);
    return [{ bone: "hips", geo: cup, color: metal, metal: true }, { bone: "hips", geo: cord, color: 0x4a2c1a, metal: false }];
  }
  if (kind === "ring") {
    // a signet on the right hand: a band round it and the stone standing proud on the back
    const band = new THREE.TorusGeometry(0.03, 0.009, 5, 10).rotateX(Math.PI / 2).translate(0, -0.06, 0);
    const stone = new THREE.OctahedronGeometry(0.022).translate(-0.032, -0.06, 0);
    return [{ bone: "handR", geo: band, color: metal, metal: true }, { bone: "handR", geo: stone, color: GEM.ring, metal: false }];
  }
  const z = fitted ? 0.16 : plate ? 0.222 : 0.125;
  const chain = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.09, 0.21, z - 0.06), new THREE.Vector3(-0.06, 0.13, z - 0.02), new THREE.Vector3(0, 0.055, z),
    new THREE.Vector3(0.06, 0.13, z - 0.02), new THREE.Vector3(0.09, 0.21, z - 0.06),
  ]), 16, 0.008, 4);
  const bezel = new THREE.TorusGeometry(0.038, 0.01, 5, 12).translate(0, 0.02, z + 0.005);
  const stone = new THREE.OctahedronGeometry(0.034).scale(1, 1.15, 0.6).translate(0, 0.02, z + 0.01);
  return [
    { bone: "chest", geo: chain, color: metal, metal: true },
    { bone: "chest", geo: bezel, color: metal, metal: true },
    { bone: "chest", geo: stone, color: GEM[kind], metal: false },
  ];
}

/** The ring as the wearer sees it: on a finger of the right first-person hand (engine/firstPerson.ts). Vertex coloured. */
export function firstPersonRing(): THREE.BufferGeometry {
  const tint = (g: THREE.BufferGeometry, hex: number) => {
    const c = new THREE.Color(hex), n = g.getAttribute("position").count;
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
    return g;
  };
  // one geometry, one draw call
  const parts = [
    tint(new THREE.TorusGeometry(0.0175, 0.0045, 5, 12).translate(-0.036, 0.035, 0.006).toNonIndexed(), SETTING.ring),
    tint(new THREE.OctahedronGeometry(0.011).translate(-0.056, 0.037, 0.006), GEM.ring),
  ];
  const ring = mergeGeometries(parts)!;
  for (const g of parts) g.dispose();
  return ring;
}
