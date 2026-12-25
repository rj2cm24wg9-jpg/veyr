import * as THREE from "three";

/**
 * How a texture is laid on a kit piece. Boxes, drums, cones and rings that arrive with three's own 0..1 uv get uv in the
 * kit's tiles, so a block of stone is the same size wherever it is used. The untextured pieces ("flat") say what they are
 * through their uv instead: hewn timber runs its grain down its longest side, thin wide sheets are cloth, the rest is plain.
 * Only uv changes: every position, normal and index is as the caller made it.
 */

/** metres one unit of uv covers, by batch key */
const KIT: Record<string, readonly [number, number]> = {
  plaster: [4, 3], stone: [2, 2], stoneGrey: [2, 2], stoneDark: [2, 2], thatch: [2, 2], shingle: [2, 2], planks: [2, 2], planksDark: [2, 2], flagstone: [3, 3],
};
/** added to u: what an untextured piece is made of (read in fabric.ts) */
export const TIMBER = 100, CLOTH = 200;

type Params = Record<string, number | boolean | undefined>;
const hsl = { h: 0, s: 0, l: 0 }, C = new THREE.Color();

/** Brown, neither pale nor bright: oak, ash, elm, in any of the palettes the zones keep. */
export function wooden(color: THREE.ColorRepresentation) {
  C.set(color).getHSL(hsl, THREE.SRGBColorSpace);
  return hsl.h > 0.035 && hsl.h < 0.13 && hsl.s > 0.08 && hsl.s < 0.56 && hsl.l > 0.12 && hsl.l < 0.6;
}

const unit = (uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, from: number, to: number) => {
  for (let i = from; i < to; i++) if (uv.getX(i) !== 0 && uv.getX(i) !== 1) return false;
  return true;
};

function tiles(geo: THREE.BufferGeometry, tu: number, tv: number) {
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute | undefined, p = (geo as THREE.BoxGeometry).parameters as unknown as Params | undefined;
  if (!uv || !p) return;
  const n = (k: string) => p[k] as number;
  let across = 0, up = 0;
  if (geo.type === "BoxGeometry") {
    if (uv.count !== 24 || !unit(uv, 0, 24)) return;
    for (let i = 0; i < 24; i++) if (uv.getY(i) !== 0 && uv.getY(i) !== 1) return;
    const w = n("width"), h = n("height"), d = n("depth"), dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < 24; i++) uv.setXY(i, (uv.getX(i) * dims[i >> 2][0]) / tu, (uv.getY(i) * dims[i >> 2][1]) / tv);
    return;
  }
  if (geo.type === "CylinderGeometry") {
    // rounded to whole tiles round the drum, so there is no seam
    across = Math.max(1, Math.round((Math.PI * (n("radiusTop") + n("radiusBottom"))) / tu));
    up = n("height") / tv;
  } else if (geo.type === "ConeGeometry") {
    across = Math.max(1, Math.round((Math.PI * 1.2 * n("radius")) / tu));
    up = Math.hypot(n("radius"), n("height")) / tv;
  } else if (geo.type === "TorusGeometry") {
    across = Math.max(1, Math.round((n("radius") * n("arc")) / tu));
    up = Math.max(0.5, (2 * Math.PI * n("tube")) / tv);
  } else return;
  let top = 0;
  for (let i = 0; i < uv.count; i++) top = Math.max(top, uv.getX(i), uv.getY(i));
  if (top > 1.0001) return; // already laid by its maker
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * across, uv.getY(i) * up);
}

/** A number in 0..1 from a piece's own size and place in its order: no two beams show the same stretch of tree. */
let nth = 0;
const luck = () => {
  const x = Math.sin(++nth * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/** Grain along a box's longest side, its ends cut across. */
export function grain(geo: THREE.BufferGeometry, w: number, h: number, d: number) {
  const pos = geo.getAttribute("position"), nor = geo.getAttribute("normal"), uv = geo.getAttribute("uv");
  const long = h >= w && h >= d ? 1 : w >= d ? 0 : 2, a = luck(), b = luck();
  for (let i = 0; i < uv.count; i++) {
    const at = [pos.getX(i), pos.getY(i), pos.getZ(i)], n = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
    const face = n[0] > n[1] && n[0] > n[2] ? 0 : n[1] > n[2] ? 1 : 2;
    const [s, t] = face === long ? [(long + 1) % 3, (long + 2) % 3] : [3 - face - long, long];
    uv.setXY(i, TIMBER + a + at[s] * 1.3 + face * 0.31, b + at[t] * (face === long ? 1.3 : 0.62));
  }
}

function flatPiece(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute | undefined, p = (geo as THREE.BoxGeometry).parameters as unknown as Params | undefined;
  if (!uv || !p) return;
  const wood = wooden(color);
  if (geo.type === "BoxGeometry") {
    const w = p.width as number, h = p.height as number, d = p.depth as number, [thin, mid, long] = [w, h, d].sort((a, b) => a - b);
    if (wood && long > mid * 1.8) grain(geo, w, h, d);
    else if (thin < 0.13 && mid > 0.28 && long > 0.5) for (let i = 0; i < uv.count; i++) uv.setXY(i, CLOTH + (uv.getX(i) % 1) * mid, uv.getY(i) * long);
  } else if (geo.type === "CylinderGeometry" && wood) {
    const r = (p.radiusTop as number) + (p.radiusBottom as number), a = luck();
    for (let i = 0; i < uv.count; i++) uv.setXY(i, TIMBER + a + uv.getX(i) * Math.max(1, Math.round(r * 4)), a + uv.getY(i) * (p.height as number) * 0.62);
  }
}

/** A small square box of window glass is a lantern's: marked by uv past 20, for its iron and its flame (engine/home-windows.ts). */
export function lampGlass(geo: THREE.BufferGeometry) {
  const p = (geo as THREE.BoxGeometry).parameters as unknown as Params | undefined, uv = geo.getAttribute("uv");
  if (geo.type !== "BoxGeometry" || !p || p.width !== p.depth || (p.width as number) > 0.42) return;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 20);
}

export function lay(key: string, geo: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  if (key === "window") return lampGlass(geo);
  if (key === "flat" || key === "timber") return flatPiece(geo, color);
  const t = KIT[key];
  if (t) tiles(geo, t[0], t[1]);
}
