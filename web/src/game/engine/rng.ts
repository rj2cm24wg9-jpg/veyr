// Gameplay randomness. Math.random in production; a fixed mulberry32 stream when the page is opened with ?seed=N,
// so that two scripted runs can be compared event for event.
// Still on Math.random, by choice, because none of it decides an outcome: particles and their emitters
// (Game.ts, particles.ts, the ash in zones/waste.ts), camera shake, the scatter of damage numbers, which idle
// line a villager says, ambient bells and choir timing (zones/mire.ts, zones/waste.ts), audio.ts, music.ts,
// and the connection id in net/room.ts.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let next: () => number = Math.random;

/** Fixes the stream; `null` (or a non-finite seed) returns to Math.random. */
export function seedRng(seed: number | null): void {
  next = seed === null || !Number.isFinite(seed) ? Math.random : mulberry32(seed);
}

/** Parses a `?seed=` value; empty/blank/non-numeric means unseeded, not stream 0. */
export function seedFromQuery(q: string | null): number | null {
  if (q === null || q.trim() === "") return null;
  const n = Number(q);
  return Number.isFinite(n) ? n : null;
}

export const rng = (): number => next();

const q = typeof location !== "undefined" ? new URLSearchParams(location.search).get("seed") : null;
const querySeed = seedFromQuery(q);
if (querySeed !== null) seedRng(querySeed);
