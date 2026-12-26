/** The turntable: one finger, the mouse or a controller's stick turns the person in front, two fingers or the wheel zoom. */
export type Point = { id: number; x: number; y: number };

/** radians turned per pixel dragged */
export const TURN = 0.01;
/** and per second with a controller's stick right over: once round in two and a half seconds */
export const STICK_TURN = 2.5;
/** zoom (0 whole figure, 1 face) per unit of wheel travel */
const WHEEL = 0.0015;

export const clampZoom = (z: number) => Math.max(0, Math.min(1, z));
export const wheelZoom = (zoom: number, deltaY: number) => clampZoom(zoom - deltaY * WHEEL);

/** Follows the pointers on the stage and says what each movement does. */
export class Turntable {
  private at = new Map<number, Point>();

  down(p: Point) {
    // a third finger changes nothing
    if (this.at.size < 2) this.at.set(p.id, { ...p });
  }

  up(id: number) {
    this.at.delete(id);
  }

  /** The turn (radians) and zoom change for one pointer's move; null when it is not one being followed. */
  move(p: Point): { turn: number; zoom: number } | null {
    const was = this.at.get(p.id);
    if (!was) return null;
    const before = this.spread();
    this.at.set(p.id, { ...p });
    if (this.at.size === 1) return { turn: (p.x - was.x) * TURN, zoom: 0 };
    // fingers twice as far apart go the whole way in, whatever the screen's size
    return { turn: 0, zoom: Math.log2(Math.max(1, this.spread()) / Math.max(1, before)) };
  }

  private spread() {
    const [a, b] = [...this.at.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
}
