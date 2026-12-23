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

/** Roughly how much of the screen a wall or doorway takes, standing up from the ground tapped, at the build camera. */
const STANDS = { w: 104, h: 126 };

/** Where the chip goes: under the tap first, then beside the piece, over it, or just clear of whatever is close by. It
 *  stays on screen and never trades the panel (`avoid`) for anything; after that it keeps off the piece being confirmed,
 *  and last off the rest of the HUD (`soft`). */
export function chipSpot(tap: { x: number; y: number }, size: { w: number; h: number }, screen: { w: number; h: number }, avoid: Rect[], soft: Rect[] = []): { x: number; y: number } {
  const { w, h } = size;
  const piece: Rect = { left: tap.x - STANDS.w / 2, right: tap.x + STANDS.w / 2, top: tap.y - STANDS.h, bottom: tap.y + 14 };
  const finger: Rect = { left: tap.x - 14, right: tap.x + 14, top: tap.y - 14, bottom: tap.y + 14 };
  const tries = [
    [tap.x - w / 2, tap.y + GAP],
    [piece.right + EDGE, tap.y - h],
    [piece.left - EDGE - w, tap.y - h],
    [tap.x - w / 2, piece.top - EDGE - h],
    [tap.x + GAP, tap.y - h / 2],
    [tap.x - GAP - w, tap.y - h / 2],
    [tap.x - w / 2, tap.y - GAP - h],
    ...avoid.flatMap((r) => [[tap.x - w / 2, r.top - h - EDGE], [r.right + EDGE, tap.y - h / 2]]),
  ];
  let best = { x: 0, y: 0 };
  let least = Infinity;
  for (const [tx, ty] of tries) {
    const x = Math.max(EDGE, Math.min(screen.w - w - EDGE, tx));
    const y = Math.max(EDGE, Math.min(screen.h - h - EDGE, ty));
    const box = { left: x, top: y, right: x + w, bottom: y + h };
    const over = (rects: Rect[]) => rects.reduce((sum, r) => sum + overlap(box, r), 0);
    const cost = over([finger, ...avoid]) * 100 + over([piece]) * 3 + over(soft);
    if (cost < least) { least = cost; best = { x, y }; }
    if (!cost) break;
  }
  return best;
}
