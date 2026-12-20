import { fightersOf } from "../../data/bosstune.ts";

export const GRAVE_KING_COURT = {
  crownAt: 0.65,
  enrageAt: 0.25,
  tells: [0.85, 0.72, 0.62],
  followupTell: 0.60,
  leapTell: 0.65,
  riposteTell: 0.55,
  recovery: 0.65,
  raise: 1.2,
  pulseGap: 2.5,
  hazardTell: 2.2,
  hazardRadius: 2.5,
  hazardDamage: 34,
  repeat: 32,
  weak: 3,
} as const;

export type GraveKingCourt = typeof GRAVE_KING_COURT;

const POSTS: ReadonlyArray<readonly [number, number]> = [[-7, 5], [7, 5], [0, 8]];

export function courtPosts(party: number) {
  return POSTS.slice(0, Math.min(3, fightersOf(party)));
}

export function courtPulses(fighters: number, court: GraveKingCourt) {
  return Array.from({ length: Math.min(4, Math.max(0, fighters)) }, (_, i) => i * 0.35)
    .flatMap((at, target) => [
      { target, at: court.raise + at },
      { target, at: court.raise + at + court.pulseGap },
    ]);
}
