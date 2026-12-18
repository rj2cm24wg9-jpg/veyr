/**
 * The griddle kit (STEVIE-04): Stevie's own moves on top of the captain's duel.
 *  - Patty barrage (every phase): he scoops and flips burning patties high; each lands on a
 *    marked spot round the player. Three, five once he is enraged. Walk out of the marks.
 *  - Grease wave (phase 2 on): the flipper slams the plate and fire runs along a line at the
 *    player, then the grease burns on the floor for a while. Step sideways, keep off the fire.
 *  - Flambé spin (phase 3): he spins in a ring of flame, drifting at the player. Back off, it
 *    cannot be parried; he is open when it stops.
 *  - Rage ("Apron's OFF!"): phase 3 opens with a roar and a blast that throws everyone back;
 *    then the order-up rite, and from then on he burns and decides faster.
 */
export const GRIDDLE = {
  flipTell: 0.7,
  flipT: 1.25,
  /** patty i lands at flipLand0 + i * flipStep of the flip, in seconds */
  flipLand0: 0.6,
  flipStep: 0.13,
  pattyR: 1.6,
  pattySpread: 2.6,
  pattyDmg: 18,
  greaseTell: 0.75,
  greaseT: 1.0,
  greaseSegs: 7,
  greaseGap: 1.7,
  greaseR: 1.35,
  greaseDmg: 20,
  /** the grease keeps burning where the wave ran */
  burnT: 3.5,
  burnDmg: 5,
  burnTick: 0.5,
  spinTell: 0.6,
  spinT: 1.7,
  spinR: 3.0,
  spinTick: 0.4,
  spinDmg: 14,
  spinSpeed: 3.4,
  rageT: 2.4,
  rageR: 6,
  rageDmg: 12,
} as const;

/** Where a barrage's patties land: the first on the mark, the rest evenly round it. Deterministic, so every client draws the same spots. */
export function pattySpots(tx: number, tz: number, n: number, spread: number = GRIDDLE.pattySpread): [number, number][] {
  const out: [number, number][] = [[tx, tz]];
  for (let i = 1; i < n; i++) {
    const a = ((i - 1) / Math.max(1, n - 1)) * Math.PI * 2 + 0.6;
    out.push([tx + Math.sin(a) * spread, tz + Math.cos(a) * spread]);
  }
  return out;
}

/** The grease wave's fire: segment i of the line from (x, z) along yaw. */
export function greaseLine(x: number, z: number, yaw: number, n: number = GRIDDLE.greaseSegs, gap: number = GRIDDLE.greaseGap): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) out.push([x + Math.sin(yaw) * gap * (i + 1), z + Math.cos(yaw) * gap * (i + 1)]);
  return out;
}
