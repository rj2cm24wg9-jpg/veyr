import { homeWindows } from "./home-windows.ts";
import * as THREE from "three";
import { leafLit, painted, windy, windyBaked, windyStems } from "./kit.ts";
import { wooded } from "../look/wood-shader.ts";
import { withRelief } from "./surface.ts";
import {
  foliageTex,
  barkTex, fernTex, flagstoneTex, nurseryPaintTex, planksTex, plasterTex, reliefTex, shingleTex, stoneTex, thatchTex, wallpaperTex, wheatTex, type ReliefOptions,
} from "./textures.ts";

export const fernMaterial = () =>
  leafLit(painted(windy(new THREE.MeshStandardMaterial({ vertexColors: true, map: fernTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.98 }), 0.08, 0.1, 1), 0.6));

/** Shared materials. Vertex colour multiplies the map, so one material serves many tints. */
import { frosted } from "./ground.ts";

export function makeMaterials() {
  // Keep the factory as the one place where shared world materials are made.  The
  // canvas maps are cached by textures.ts, so each entry below reuses the existing
  // atlas rather than allocating a second image for the PBR pass.
  const B = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, ...o });
  const L = (o: THREE.MeshStandardMaterialParameters, roughness = 0.82) => painted(new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...o }));
  /** painted, with the relief its own texture implies (Medium and High) */
  const R = (map: THREE.Texture, roughness: number, relief: ReliefOptions) => withRelief(L({ map }, roughness), () => reliefTex(map, relief));
  return {
    plaster: R(plasterTex(), 0.96, { depth: 2, darkProud: true, wear: 0.25 }),
    stone: R(stoneTex("bone"), 0.95, { depth: 3.4, wear: 0.7 }),
    stoneGrey: R(stoneTex("grey"), 0.95, { depth: 4, wear: 0.8 }),
    stoneDark: R(stoneTex("dark"), 0.96, { depth: 5, wear: 1 }),
    thatch: frosted(R(thatchTex(), 1, { depth: 2.4, wear: 0.2 })),
    shingle: frosted(R(shingleTex(), 0.94, { depth: 3.4, wear: 0.8 })),
    planks: R(planksTex("warm"), 0.88, { depth: 2.8, wear: 0.7 }),
    planksDark: R(planksTex("dark"), 0.9, { depth: 3.4, wear: 0.8 }),
    paint: R(nurseryPaintTex(), 0.86, { depth: 0.8, wear: 0.2 }),
    wallpaper: R(wallpaperTex(), 0.94, { depth: 0.3, wear: 0.1 }),
    flagstone: R(flagstoneTex(), 0.92, { depth: 3.4, wear: 1 }),
    flat: L({}, 1),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.24 }),
    window: homeWindows(new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: 0xffb050, emissiveIntensity: 0, roughness: 0.28 })),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a2a }),
    bark: R(barkTex(false), 1, { depth: 4, wear: 0.3 }),
    fern: fernMaterial(),
    grass: frosted(windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.12, 0.05, 0.6), true),
    wheat: painted(windy(B({ map: wheatTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.98 }), 0.16, 0.2, 1.2), 0.6),
    foliage: wooded(painted(windyBaked(B({ map: foliageTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.94 }), 0.35), 0.7)),
    clutter: windyStems(L({}), 0.35),
  };
}

export type Mats = ReturnType<typeof makeMaterials>;
