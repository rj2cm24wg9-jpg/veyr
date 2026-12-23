import { BUILD, piecePoint, type Homestead, type Piece } from "./homestead.ts";

/**
 * The quintain: a post to strike, whose arm turns with the blow and brings a sandbag round behind it. Rolling as the bag
 * passes is a clean roll; standing still is a knock. Practice only: it takes no health and pays no experience or marks.
 */
export const QUINTAIN = {
  /** how far out the bag hangs, and how close it must pass to catch somebody */
  bag: 1.3, touch: 0.6,
  /** a roll leaves the bag's reach at once, so one that takes somebody this near clear of it counts */
  miss: 1.5,
  /** the post, as something to hit */
  radius: 0.3, height: 2,
  /** turn speeds, in radians a second: the most a blow gives, and the least that still knocks */
  top: 6.5, soft: 1.1,
  drag: 0.38,
  /** how far the bag must travel after a blow before it can catch anyone, so it never does so on the spot */
  arm: 0.7,
  /** clear ground the arm needs around the post */
  room: 1.45,
} as const;

export type Quintain = { angle: number; spin: number; travelled: number; touching: boolean; run: number };
export const restingQuintain = (angle = 0): Quintain => ({ angle, spin: 0, travelled: 0, touching: false, run: 0 });

/** A blow turns the arm, harder blows faster. A turning arm keeps its way round; a still one goes the way it was struck. */
export function strikeQuintain(q: Quintain, dmg: number, way: 1 | -1) {
  const turn = Math.abs(q.spin) > 0.4 ? Math.sign(q.spin) : way;
  q.spin = turn * Math.min(QUINTAIN.top, Math.abs(q.spin) * 0.5 + 3.4 + Math.max(0, dmg) / 30);
  q.travelled = 0;
}

/** Where the bag hangs, from the post, once the piece faces `yaw`. */
export function bagAt(q: Quintain, yaw: number) {
  const a = q.angle + yaw;
  return { x: -Math.cos(a) * QUINTAIN.bag, z: Math.sin(a) * QUINTAIN.bag };
}

export type BagTouch = "clean" | "block" | "knock";
/**
 * Turns the arm for `dt`. `who` is the player from the post; `guard` is what they are doing about it.
 * Answers once each time the bag reaches them.
 */
export function turnQuintain(q: Quintain, dt: number, yaw: number, who: { x: number; z: number } | null, guard: "roll" | "block" | null): BagTouch | null {
  if (!q.spin) return null;
  let out: BagTouch | null = null;
  // short steps, so a slow frame cannot carry the bag through somebody
  const steps = Math.max(1, Math.ceil(Math.abs(q.spin) * dt / 0.15));
  for (let i = 0; i < steps && !out; i++) {
    q.angle += q.spin * dt / steps;
    q.travelled += Math.abs(q.spin) * dt / steps;
    q.spin *= Math.exp(-QUINTAIN.drag * dt / steps);
    if (!who) continue;
    const bag = bagAt(q, yaw);
    const near = Math.hypot(who.x - bag.x, who.z - bag.z);
    if (near > QUINTAIN.miss * 1.2) q.touching = false;
    if (near > (guard === "roll" ? QUINTAIN.miss : QUINTAIN.touch) || q.touching || q.travelled < QUINTAIN.arm || Math.abs(q.spin) < QUINTAIN.soft) continue;
    q.touching = true;
    if (guard === "roll") { q.run++; out = "clean"; }
    else {
      if (guard !== "block") q.run = 0;
      q.spin *= 0.3;
      out = guard === "block" ? "block" : "knock";
    }
  }
  if (Math.abs(q.spin) < 0.12) q.spin = 0;
  q.angle %= Math.PI * 2;
  return out;
}

/** The arm turns above head height and wider than its cell, so it needs open sky and no wall within its reach. */
export function swingRoomIssue(plot: Homestead, piece: Piece): string | null {
  const inWay = (p: Piece) => p.kind === "roof" || BUILD[p.kind].footprint === "edge" && p.kind !== "fence";
  const at = piecePoint(piece);
  const close = (p: Piece) => { const b = piecePoint(p); return Math.hypot(at.x - b.x, at.z - b.z) < 2.5; };
  if (piece.kind === "quintain") {
    if (plot.pieces.some((p) => p.kind === "quintain" && close(p))) return "Too close to the other quintain.";
    return plot.pieces.some((p) => inWay(p) && close(p)) ? "The arm needs open sky and room to swing." : null;
  }
  return inWay(piece) && plot.pieces.some((p) => p.kind === "quintain" && close(p)) ? "The quintain's arm swings here." : null;
}

export const quintainLabel = (best: number) => best ? `Steady it · best run ${best}` : "Steady the quintain";
export function quintainTally(best: number, blow: number) {
  if (!best && !blow) return "Strike the post, then roll as the sandbag comes round.";
  return `Hardest blow ${blow}. ${best ? `Best run: ${best} clean ${best === 1 ? "roll" : "rolls"}.` : "Now roll as the sandbag comes round."}`;
}
