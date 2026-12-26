/** Trees, bushes and what lies on a woodland floor, each in three details; and the painted leaves they wear. */
import * as THREE from "three";
import { bouldersOf, bushesOf, kinOf, logsOf, stumpsOf } from "/src/game/look/grove.ts";
import { paintLeaves } from "/src/game/look/leaves.ts";
import { rng } from "/src/game/engine/noise.ts";
import { fernGeo, flowerGeo, mushroomGeo } from "/src/game/engine/kit.ts";
import { fernTex } from "/src/game/engine/textures.ts";
import type { Shape } from "./page.ts";

/**
 * UV: a leaf's place on the leaf sheet, or bark in tiles of its scan. UV2: x which skin (0 leaf, 1 oak, 2 pine, 3 birch,
 * 4 rock, 5 plain wood), y above 0 how readily moss takes there, below 0 how far the wood gives in a gust.
 */
function grown(name: string, geo: THREE.BufferGeometry): Shape {
  const uv = geo.getAttribute("uv"), bark = geo.getAttribute("aBark");
  const leaf = (i: number) => bark.getZ(i) < 0.5 && uv.getX(i) > 0.015;
  return {
    name, geo,
    uv: (i) => (leaf(i) ? [uv.getX(i), 1 - uv.getY(i)] : [bark.getX(i), -bark.getY(i)]),
    uv2: (i) => (leaf(i) ? [0, 0] : [bark.getZ(i) < 0.5 ? 5 : bark.getZ(i), bark.getW(i)]),
  };
}
const family = (name: string, kin: readonly (readonly THREE.BufferGeometry[])[]) =>
  [...new Set(kin)].flatMap((lods, i) => lods.map((g, l) => grown(`${name}_${i}_${l}`, g)));

export function trees() {
  const oak = [...new Set(kinOf("oak"))]; // the last one died standing
  return { shapes: [...family("oak", oak.slice(0, -1)), ...family("snag", oak.slice(-1)), ...family("beech", kinOf("beech")), ...family("pine", kinOf("pine")), ...family("young", kinOf("young")), ...family("giant", kinOf("giant"))] };
}

/** `skin` 6: a small thing in its own painted colours. 7: a frond, cut out of the fern picture at the foot of the leaf sheet. */
function painted(name: string, geo: THREE.BufferGeometry, skin: number): Shape {
  const uv = geo.getAttribute("uv");
  return { name, geo, uv: (i) => (uv ? [uv.getX(i), 1 - uv.getY(i)] : [0, 0]), uv2: () => [skin, 0] };
}

export function floor() {
  const small = [painted("fern_0_0", fernGeo(), 7), painted("flower_0_0", flowerGeo(11), 6), painted("mushroom_0_0", mushroomGeo(3), 6)];
  return { shapes: [...family("bush", bushesOf()), ...family("boulder", bouldersOf()), ...family("log", logsOf(5, 0.42)), ...family("stump", stumpsOf(0.5, 0.6)), ...small] };
}

/**
 * What grows and lies between the trees, as ready beds a few metres wide: a bush or two, ferns in their clumps, stones sunk
 * in moss, a fallen branch, mushrooms. One bed is one piece, in two details, so a square of the wood is one draw.
 */
export function beds() {
  const bush = [...new Set(bushesOf())], rock = [...new Set(bouldersOf())], log = logsOf(5, 0.42), stump = stumpsOf(0.5, 0.6), shapes: Shape[] = [];
  const fern = fernGeo(), small = [flowerGeo(11), flowerGeo(5)], shroom = mushroomGeo(3);
  for (let i = 0; i < 8; i++) {
    const r = rng(400 + i * 31), put: { name: string; geos: readonly THREE.BufferGeometry[]; x: number; z: number; turn: number; size: number; sink: number }[] = [];
    const at = (reach: number): [number, number] => { const a = r() * 6.2832, d = Math.sqrt(r()) * reach; return [Math.cos(a) * d, Math.sin(a) * d]; };
    const add = (name: string, geos: readonly THREE.BufferGeometry[], [x, z]: [number, number], size: number, sink = 0) => put.push({ name, geos, x, z, turn: r() * 6.2832, size, sink });
    const wood = i < 5; // the last three are for open ground
    if (wood) {
      add("bush", bush[i % bush.length], at(1.4), 0.75 + r() * 0.5);
      if (i % 2) add("bush", bush[(i + 1) % bush.length], at(2.6), 0.5 + r() * 0.35);
      if (i === 1) add("log", log[0], [0.4, -1.2], 0.62, 0.1);
      if (i === 3) add("stump", stump[0], [-1.6, 0.8], 0.9, 0.05);
    }
    for (let k = 0; k < (wood ? 2 : 1); k++) add("rock", rock[(i + k) % rock.length], at(2.8), 0.2 + r() * 0.24, 0.12);
    const clump = at(2);
    for (let k = 0; k < (wood ? 9 : 3); k++) { const [dx, dz] = at(1.3); add("fern", [fern], [clump[0] + dx, clump[1] + dz], 0.8 + r() * 0.7); }
    for (let k = 0; k < (wood ? 2 : 6); k++) add("small", [small[(i + k) % 2]], at(3), 0.8 + r() * 0.5);
    if (wood && i % 2 === 0) add("small", [shroom], at(1.6), 0.8 + r() * 0.6);
    for (let l = 0; l < 2; l++) {
      const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], uv2: number[] = [], idx: number[] = [];
      for (const p of put) {
        if (l && p.name === "small") continue;
        const far = p.geos[Math.min(l + (p.name === "bush" ? 0 : 1), p.geos.length - 1)], g = far.clone();
        g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p.x, -p.sink * p.size * 2, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.turn), new THREE.Vector3(p.size, p.size, p.size)));
        const s = g.getAttribute("aBark") ? grown("", g) : painted("", g, p.name === "fern" ? 7 : 6), base = pos.length / 3, P = g.getAttribute("position"), N = g.getAttribute("normal"), C = g.getAttribute("color");
        for (let k = 0; k < P.count; k++) {
          pos.push(P.getX(k), P.getY(k), P.getZ(k)); nor.push(N.getX(k), N.getY(k), N.getZ(k));
          const dim = p.name === "fern" ? 1 / 1.5 : 1; // painted brighter than white: the shader gives it back
          C ? col.push(C.getX(k) * dim, C.getY(k) * dim, C.getZ(k) * dim) : col.push(1, 1, 1);
          uv.push(...s.uv(k)); uv2.push(...s.uv2(k));
        }
        for (let k = 0; k < g.index!.count; k++) idx.push(base + g.index!.getX(k));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      shapes.push({ name: `bed_${i}_${l}`, geo, uv: (k) => [uv[k * 2], uv[k * 2 + 1]], uv2: (k) => [uv2[k * 2], uv2[k * 2 + 1]] });
    }
  }
  return { shapes };
}

/** One sheet of four sprays, oak, birch, pine and bush, each a quarter. What is clear keeps the colour of the leaf beside it. */
export function leaves() {
  const n = 2048, c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = c.height = n;
  const at = { oak: [0, 1], beech: [1, 1], pine: [0, 0], bush: [1, 0] } as const; // quarters, from the top left
  Object.entries(at).forEach(([kind, [x, y]], i) => {
    g.save();
    g.translate((x * n) / 2, (y * n) / 2);
    g.beginPath();
    g.rect(0, 0, n / 2, n / 2);
    g.clip();
    g.scale(n / 512, n / 512);
    paintLeaves(g, rng(91 + i * 17), kind as "oak");
    g.restore();
  });
  return { pictures: { leaves: c, fern: fernTex().image as HTMLCanvasElement } };
}
