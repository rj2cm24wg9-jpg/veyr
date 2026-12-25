// Single producer at the selected controller boundary. Use performance.now() in ms
// for both capture and delivery. A native event bridge can supply buffered samples
// while JS is blocked. Polling a latest-state API cannot reconstruct unseen edges.
// Never drive this from rumble, hint readers or another PadReader.
export type TapButton = 0 | 1 | 9;
export type TapRoute = "menu" | "play" | "blocked";
export interface TapContext {
  // Change device generation on reconnect, even at the same Gamepad.index.
  device: string | null;
  route: TapRoute;
  // Advance on menu root, focused control, modal, visibility or scene change.
  focus: number;
}
type Tap = { button: TapButton; at: number; shifted: boolean; releasedAt?: number };
const keys = [0, 1, 9] as const;

export class PadTapQueue {
  private pending: Tap[] = [];
  private context?: TapContext;
  private held = new Set<TapButton>();
  private last = new Map<TapButton, number>();
  private clock = -Infinity;
  private counts = { samples: 0, captured: 0, delivered: 0, expired: 0,
    invalidated: 0, overflow: 0, debounced: 0, badTime: 0 };

  diagnostics() { return { ...this.counts, queued: this.pending.length }; }

  private advance(at: number, ctx: TapContext) {
    if (!Number.isFinite(at) || at < this.clock) {
      this.counts.badTime++;
      return false;
    }
    // Drain native event batches in order before calling take() for the frame.
    this.clock = at;
    const old = this.context;
    if (!old || old.device !== ctx.device || old.route !== ctx.route || old.focus !== ctx.focus) {
      this.counts.invalidated += this.pending.length;
      this.pending.length = 0;
      this.last.clear();
      // A replacement pad may arrive with A already held. Require release first.
      if (old && old.device !== ctx.device) this.held = new Set(keys);
      this.context = { ...ctx };
    }
    while (this.pending.length && at - this.pending[0].at > 500) {
      this.pending.shift();
      this.counts.expired++;
    }
    return true;
  }

  // Pass the entire down set at each sample, including idle samples. For null
  // devices pass an empty set. Holds never repeat. D-pad repeat stays in PadMenu.
  capture(at: number, ctx: TapContext, down: ReadonlySet<number>) {
    if (!this.advance(at, ctx)) return;
    this.counts.samples++;
    for (const button of keys) {
      if (!down.has(button)) {
        // A newer press may already be held by the time the consumer drains
        // two taps. Pair the release with its original edge, not the latest down.
        if (this.held.delete(button)) {
          for (const tap of this.pending) {
            if (tap.button === button && tap.releasedAt === undefined) tap.releasedAt = at;
          }
        }
        continue;
      }
      if (this.held.has(button)) continue;
      this.held.add(button);
      if (ctx.device === null || ctx.route === "blocked") continue;
      if (at - (this.last.get(button) ?? -Infinity) < 24) {
        this.counts.debounced++;
        continue;
      }
      this.last.set(button, at);
      if (this.pending.length === 32) {
        this.pending.shift();
        this.counts.overflow++;
      }
      this.pending.push({ button, at, shifted: down.has(4) });
      this.counts.captured++;
    }
  }

  // One consumer. Resolve the current context again before each dispatch.
  // Replace raw 0/1/9 presses, never append to them. For a completed gameplay
  // tap deliver down then up with its captured LB modifier. Preserve live holds.
  take(at: number, ctx: TapContext): Tap | undefined {
    if (!this.advance(at, ctx)) return;
    const tap = this.pending.shift();
    if (tap) this.counts.delivered++;
    return tap;
  }
}
