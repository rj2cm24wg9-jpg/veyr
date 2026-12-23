// W10: the decisions behind the touch confirm chip (placeConfirmMount.ts draws it). No DOM in here, so node can test it.

export type Rect = { left: number; top: number; right: number; bottom: number };
export type Verdict = "ok" | "blocked" | "salvage";

/** The ghost's own colours (world/homestead-view.ts), so the chip and the piece always say the same thing. */
export const VERDICT_HEX: Record<Verdict, string> = { ok: "#70ed9a", blocked: "#ff5c54", salvage: "#ffba54" };

/** What the build panel says about the piece being aimed. */
export type Aim = { valid: boolean; busy: boolean; removing: boolean; piece: string; status: string };
export type Chip = { verdict: Verdict; action: string; line: string; ready: boolean };

/** Colour is never the only signal: the line says it in words and the button is dead unless the piece can go down. */
export function chipFor(aim: Aim): Chip {
  const action = aim.removing ? "Salvage" : "Place";
  if (!aim.valid) return { verdict: "blocked", action, ready: false, line: aim.status || "Not here." };
  return { verdict: aim.removing ? "salvage" : "ok", action, ready: !aim.busy, line: aim.busy ? "Working…" : aim.removing ? "Take this piece down" : `${aim.piece} fits here` };
}

/** Whether a finger's travel still counts as a tap on the ground: the same rule ui/Controls.tsx aims by. The stick's
 *  side measures from where the thumb landed, the look side adds up all it moved. */
export const TAP_SLOP = 6;
export function isTap(track: { stick: boolean; straight: number; travelled: number }): boolean {
  return (track.stick ? track.straight : track.travelled) < TAP_SLOP;
}

const EDGE = 8;
/** Clear of the fingertip and of the foot of the piece. */
const GAP = 30;

const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** Roughly the screen a piece takes around the ground tapped, measured on an upright phone at the build camera, where it
 *  is largest: a wall or doorway stands up from it, a floor lies flat on it, a chest is low and narrow. */
type Shape = { w: number; up: number; down: number };
const STANDING: Shape = { w: 104, up: 126, down: 14 };
const FLAT: Shape = { w: 104, up: 40, down: 28 };
const LOW: Shape = { w: 56, up: 64, down: 28 };
const SHAPES: Record<string, Shape> = { Floor: FLAT, Chest: LOW, Campfire: LOW, Bedroll: LOW, Palisade: { ...STANDING, up: 160 } };
/** In salvage the panel names the piece picked, not the one aimed at, so allow for a tall one. */
export const shapeOf = (aim: Pick<Aim, "piece" | "removing">): Shape => (!aim.removing && SHAPES[aim.piece]) || STANDING;
/** A piece stands in the middle of its 2 m cell, so up to half a cell to either side of the thumb. */
const SNAP = 47;

export type Around = {
  /** never covered: the build panel and the view button */
  avoid: Rect[];
  /** the quest title and its line */
  quest?: Rect[];
  /** the rest of the HUD, given up last */
  soft?: Rect[];
  shape?: Shape;
};

/** Where a chip of this size goes: under the tap first, then beside the piece, over it, or just clear of whatever is
 *  close by. It stays on screen and never trades the panel for anything; after that it keeps off the quest, then the
 *  piece being confirmed and where it may have snapped to, and last the rest of the HUD. `cost` is 0 when it covers none of them. */
export function chipSpot(tap: { x: number; y: number }, size: { w: number; h: number }, screen: { w: number; h: number }, { avoid, quest = [], soft = [], shape = STANDING }: Around): { x: number; y: number; cost: number } {
  const { w, h } = size;
  const piece: Rect = { left: tap.x - shape.w / 2, right: tap.x + shape.w / 2, top: tap.y - shape.up, bottom: tap.y + shape.down };
  const reach: Rect = { ...piece, left: piece.left - SNAP, right: piece.right + SNAP };
  const finger: Rect = { left: tap.x - 14, right: tap.x + 14, top: tap.y - 14, bottom: tap.y + 14 };
  const near = avoid.map((r) => ({ left: r.left - EDGE, right: r.right + EDGE, top: r.top - EDGE, bottom: r.bottom + EDGE }));
  const tries = [
    [tap.x - w / 2, tap.y + Math.max(GAP, shape.down + EDGE)],
    [reach.right + EDGE, tap.y - h],
    [reach.left - EDGE - w, tap.y - h],
    [piece.right + EDGE, tap.y - h],
    [piece.left - EDGE - w, tap.y - h],
    [tap.x - w / 2, piece.top - EDGE - h],
    ...quest.flatMap((r) => [[piece.right + EDGE, r.bottom + EDGE], [piece.left - EDGE - w, r.bottom + EDGE]]),
    [tap.x + GAP, tap.y - h / 2],
    [tap.x - GAP - w, tap.y - h / 2],
    [tap.x - w / 2, tap.y - GAP - h],
    ...avoid.flatMap((r) => [[tap.x - w / 2, r.top - h - EDGE], [r.right + EDGE, tap.y - h / 2]]),
  ];
  let best = { x: 0, y: 0, cost: Infinity };
  for (const [tx, ty] of tries) {
    const x = Math.max(EDGE, Math.min(screen.w - w - EDGE, tx));
    const y = Math.max(EDGE, Math.min(screen.h - h - EDGE, ty));
    const box = { left: x, top: y, right: x + w, bottom: y + h };
    // weights far enough apart that a sliver of the quest is never traded for a clearer view of the piece
    const over = (rects: Rect[]) => rects.reduce((sum, r) => sum + overlap(box, r), 0);
    const cost = over([finger, ...near]) * 1e6 + over(quest) * 1e3 + over([piece]) * 3 + over([reach]) + over(soft);
    if (cost < best.cost) best = { x, y, cost };
    if (!cost) break;
  }
  return best;
}

/** The chip lies wide, or stacks narrow where wide would cover something: beside a wall on an upright phone there is a
 *  clear column on each side, but no clear row above or below. */
export function chipLayout(tap: { x: number; y: number }, sizes: Record<"wide" | "tall", { w: number; h: number }>, screen: { w: number; h: number }, around: Around) {
  const wide = { form: "wide" as const, ...chipSpot(tap, sizes.wide, screen, around) };
  if (!wide.cost) return wide;
  const tall = { form: "tall" as const, ...chipSpot(tap, sizes.tall, screen, around) };
  return tall.cost < wide.cost ? tall : wide;
}
