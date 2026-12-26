import * as THREE from "three";
import { STEEL_ARMOUR } from "./steel-armour.data.ts";

const SHOE = 0xc6cbd6;

/** Plates are lit from the front and cooler toward the back, so each lame reads apart from the next even on Low. */
const PAINT = {
  lit: { color: 0xdfe3ea, metal: true },
  mid: { color: 0xbcc2d0, metal: true },
  shade: { color: 0x8f94aa, metal: true },
  back: { color: 0x9da2b6, metal: true },
  gilt: { color: 0xe0a94a, metal: true },
  mail: { color: 0x4b4f60, metal: false },
  leather: { color: 0x4a3226, metal: false },
  thumb: { color: 0x4a3226, metal: false },
  shoe: { color: SHOE, metal: true },
  sole: { color: new THREE.Color(SHOE).multiplyScalar(0.45).getHex(), metal: false }, // SOLE_SHADE in rig.ts
} as const;

export type SteelSlot = keyof typeof STEEL_ARMOUR;

/** The steel set, fitted to the hero's body in Blender (tools/asset-pipeline/steel-armour.py), one slot at a time. */
export function steelParts(slot: SteelSlot) {
  return STEEL_ARMOUR[slot].map((part) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(part.p.map((v) => v / 10000), 3));
    geo.setIndex([...part.i]);
    geo.computeVertexNormals();
    return { bone: part.bone, geo, ...PAINT[part.paint] };
  });
}
