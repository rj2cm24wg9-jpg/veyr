import type * as THREE from "three";
import { rng } from "../engine/noise.ts";
import { growBush, growTree, type Species } from "./trees.ts";
import { growBoulder, growLog, growStump } from "./stones.ts";
import type { Kin } from "./woodland.ts";

/**
 * The shapes a wood is made of, grown when first asked for and kept: they are copied into each zone's batch, never drawn
 * themselves. `kinOf` is what a call for one tree of the seeded placement may stand for.
 */
const kept = new Map<string, unknown>();
const keep = <T>(key: string, make: () => T): T => {
  let v = kept.get(key) as T | undefined;
  if (v === undefined) kept.set(key, (v = make()));
  return v;
};
const mix = (kind: Exclude<Species, "bush">, seed: number, lo: number, hi: number, r0: number, r1: number) => {
  const r = rng(seed * 331 + kind.length);
  return keep(`${kind}${seed}`, () => growTree(kind, seed, lo + (hi - lo) * r(), r0 + (r1 - r0) * r()));
};

/** Every kind's family. The girths sit inside the trunk collision the seeded placement gives that kind. */
export function kinOf(kind: "oak" | "beech" | "pine" | "giant" | "young"): Kin {
  if (kind === "giant") return [mix("giant", 1, 32, 35, 2.7, 3), mix("giant", 2, 30, 34, 2.7, 3)].map((g) => g.lods);
  if (kind === "beech") return [1, 2, 3].map((s) => mix("beech", s, 11, 14.5, 0.22, 0.29).lods);
  if (kind === "pine") return [0, 1, 2, 3].map((s) => mix("pine", s, 14.5, 20, 0.3, 0.38).lods);
  if (kind === "young") return [1, 2, 3].map((s) => mix("young", s, 5.5, 8, 0.12, 0.18).lods);
  // most oaks are whole; about one in fourteen died standing
  const whole = [1, 2, 3, 4].map((s) => mix("oak", s, 14, 19, 0.52, 0.68).lods), dead = mix("snag", 1, 11, 14, 0.5, 0.6).lods;
  return [...whole, ...whole, ...whole, whole[0], dead];
}
export const snagsOf = (seed: number, H: number, R: number): Kin => [0, 1].map((k) => keep(`snag${seed}${k}`, () => growTree("snag", seed * 2 + k, H, R)).lods);
export const bushesOf = (size = 1): Kin => [1, 2, 3].map((s) => keep(`bush${s}:${size}`, () => growBush(s, size)).lods);
export const bouldersOf = (mossy = true, tone = 0x8a847a): Kin => [1, 2, 3, 4, 5].map((s) => keep(`rock${s}${mossy}${tone}`, () => growBoulder(s, mossy, tone)));
export const logsOf = (len: number, rad: number): Kin => [1, 2].map((s) => keep(`log${s}${len}${rad}`, () => growLog(len, rad, s)));
export const stumpsOf = (rad: number, h: number): Kin => [1, 2].map((s) => keep(`stump${s}${rad}${h}`, () => growStump(rad, h, s)));

/** A shape to hand to `Woodland.add`: the first of its kin, darkened if the land asks for it (red, green, blue, wood). */
export function stand(kin: Kin, shade?: readonly number[], conifer = false): THREE.BufferGeometry {
  const g = kin[0][0].clone();
  g.userData = { kin, shade, conifer };
  return g;
}
