import * as THREE from "three";
import { IRON_CUIRASS } from "./iron-cuirass.data.ts";

/**
 * The fitted iron cuirass: breast and back plate, waist lames, layered pauldrons over a slim arming sleeve.
 * Modelled in Blender (tools/asset-pipeline/iron-cuirass.py) to the hero's torso. Iron is painted matte
 * (metal renders near black here), lit plates warmer and shaded ones toward violet.
 */
const PAINT = {
  front: { color: 0x7d7880, metal: false }, shade: { color: 0x656170, metal: false }, flank: { color: 0x514e62, metal: false }, back: { color: 0x494658, metal: false },
  rim: { color: 0xc4b49a, metal: false }, brass: { color: 0xc89a42, metal: false },
  leather: { color: 0x5c3b25, metal: false }, cloth: { color: 0x66503a, metal: false },
} as const;

export function ironCuirass() {
  return IRON_CUIRASS.map((part) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(part.p.map((v) => v / 10000), 3));
    geo.setIndex([...part.i]);
    geo.computeVertexNormals();
    return { bone: part.bone, geo, ...PAINT[part.paint] };
  });
}
