import * as THREE from "three";
import { IRON_CUIRASS, IRON_FAULD, LEATHER_JERKIN } from "./fitted-armour.data.ts";

/**
 * Armour fitted to the hero: the iron cuirass, the leather jerkin and the iron hip fauld, modelled in Blender
 * (tools/asset-pipeline/fitted-armour.py). All matte (metal renders near black here), lit plates warmer and
 * shaded ones toward violet.
 */
const PAINT = {
  front: 0x7d7880, shade: 0x656170, flank: 0x514e62, back: 0x494658, rim: 0xc4b49a, brass: 0xc89a42,
  leather: 0x5c3b25, cloth: 0x66503a,
  hide: 0x8a5c36, hideShade: 0x70482e, hideFlank: 0x5a3b30, hideBack: 0x4c3330, strap: 0x35231a, cord: 0xcdbb92, linen: 0x8d7d60,
} as const;

/** plate and leather colours the fitted iron legs share with the cuirass */
export const FITTED_IRON = { base: PAINT.shade, trim: PAINT.flank } as const;

function build(data: typeof IRON_CUIRASS | typeof LEATHER_JERKIN | typeof IRON_FAULD) {
  return data.map((part) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(part.p.map((v) => v / 10000), 3));
    geo.setIndex([...part.i]);
    geo.computeVertexNormals();
    return { bone: part.bone, geo, color: PAINT[part.paint], metal: false };
  });
}

export const ironCuirass = () => build(IRON_CUIRASS);
export const leatherJerkin = () => build(LEATHER_JERKIN);
export const ironFauld = () => build(IRON_FAULD);
