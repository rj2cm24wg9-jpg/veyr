// The Xbox app sends every change of its controller to the page, and the game looks once a frame. When a frame takes
// longer than a tap, the press and the release both arrive between two looks and the press was never there: on a slow
// console the menus seem dead. This listens to the same messages and keeps a press until a look has seen it.
// Message and flags: xbox/Veyrmarch/Bridge/bridge.js (the app's side).

/** W3C button -> the app's flag (Windows.Gaming.Input.GamepadButtons). 6 and 7 are the triggers, sent apart. */
const FLAGS = [4, 8, 16, 32, 1024, 2048, 0, 0, 2, 1, 4096, 8192, 64, 128, 256, 512];
/** the same pull that counts as down when the game looks (PadReader) */
const PULL = 0.35;
/** and as let go */
const EASED = 0.25;

const NONE: ReadonlySet<number> = new Set();

export class ShellTaps {
  private held = new Map<number, Set<number>>();
  private unseen = new Map<number, Set<number>>();
  /** controllers that went, or that the app stopped reading */
  private away = new Set<number>();
  /** held since before it came back: no press until let go */
  private old = new Map<number, Set<number>>();

  /** One message from the app. Anything that is not about a controller is ignored. */
  hear(data: unknown) {
    const m = data as { t?: string; v?: number; i?: number; on?: boolean; b?: number; l?: number; r?: number } | null;
    if (!m || typeof m !== "object") return;
    // the app lost the screen: nothing pressed before that may act afterwards
    if (m.t === "rest" || m.t === "suspend") {
      for (const i of this.held.keys()) this.away.add(i);
      this.held.clear();
      this.unseen.clear();
      this.old.clear();
      return;
    }
    if (m.t !== "pad" || m.v !== 1 || typeof m.i !== "number") return;
    if (!m.on) {
      if (this.held.delete(m.i)) this.away.add(m.i);
      this.unseen.delete(m.i);
      this.old.delete(m.i);
      return;
    }
    const flags = m.b ?? 0;
    const down = new Set<number>();
    FLAGS.forEach((f, n) => {
      if (n === 6 ? (m.l ?? 0) > PULL : n === 7 ? (m.r ?? 0) > PULL : flags & f) down.add(n);
    });
    const was = this.held.get(m.i);
    const old = this.away.delete(m.i) ? new Set(down)
      : new Set([...(this.old.get(m.i) ?? [])].filter((b) => (b === 6 ? (m.l ?? 0) > EASED : b === 7 ? (m.r ?? 0) > EASED : down.has(b))));
    this.old.set(m.i, old);
    const unseen = this.unseen.get(m.i) ?? new Set<number>();
    for (const b of down) if (!was?.has(b) && !old.has(b)) unseen.add(b);
    this.held.set(m.i, down);
    this.unseen.set(m.i, unseen);
  }

  /** The window lost the screen: what is held now is no press until it is let go. */
  rest() {
    for (const [i, down] of this.held) this.old.set(i, new Set(down));
    this.unseen.clear();
  }

  /** The buttons still held from before this controller, or the screen, came back. */
  stale(index: number): ReadonlySet<number> {
    return this.old.get(index) ?? NONE;
  }

  /** The buttons pressed on this controller since the last look. */
  take(index: number): number[] {
    const out = [...(this.unseen.get(index) ?? [])];
    this.unseen.clear();
    return out;
  }
}
