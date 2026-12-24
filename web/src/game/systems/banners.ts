/**
 * The large words across the screen (a level, a fallen boss, a deed, a quest done), one at a time.
 *
 * A banner only spends time the player can see. While something covers the middle of the screen (the prize a boss
 * leaves, an ending, a death, a menu, a loading picture) nothing is shown and nothing runs out; what was cut short before it
 * could be read is said again afterwards. The clock is the frame's own, so a hitch does not eat the words either.
 */
export type BannerKind = "level" | "fell";
export type Banner = { title: string; sub: string; at: number; kind?: BannerKind; out?: boolean };

/** seconds on screen, and how much less when another is waiting */
export const HOLD = 5.2;
export const HOLD_BUSY = 3.8;
/** the last of them, while it fades */
export const FADE = 0.6;
/** shown for less than this, it has not been read */
export const READ = 2.4;
const QUEUE = 4;
/** the most a banner waits, in all, for blows that thin it to pass */
export const THIN = 8;

const rank = (b: { kind?: BannerKind }) => (b.kind === "fell" ? 2 : b.kind === "level" ? 1 : 0);

export class Banners {
  private now: Omit<Banner, "at" | "out"> | null = null;
  private wait: Omit<Banner, "at" | "out">[] = [];
  private shown = 0;
  private thinned = 0;
  private covered = false;
  /** Tells one banner from the next. Never a whole number: the messages beside it on the screen count 1, 2, 3, and two alike leave old words standing. */
  private at = 0.5;

  /** what to draw this frame */
  get view(): Banner | null {
    if (!this.now || this.covered) return null;
    return { ...this.now, at: this.at, ...(this.shown > this.hold - FADE ? { out: true } : {}) };
  }
  private get hold() {
    return this.wait.length ? HOLD_BUSY : HOLD;
  }

  show(title: string, sub: string, kind?: BannerKind) {
    const b = { title, sub, ...(kind ? { kind } : {}) };
    // two levels in one payment are one piece of news: the later says it all
    if (kind === "level") {
      this.wait = this.wait.filter((x) => x.kind !== "level");
      if (this.now?.kind === "level") this.now = null;
    }
    if (!this.now) return this.start(b);
    if (this.shown >= READ && rank(b) >= rank(this.now)) return this.start(b);
    // greater news goes first, unless the lesser is already being read
    if (rank(b) > rank(this.now) && (this.covered || this.shown < 0.4)) {
      this.enqueue(this.now);
      return this.start(b);
    }
    this.enqueue(b);
  }

  /**
   * One frame. `covered`: something stands in front of the words. `thin`: a blow is on its way and they are drawn faint
   * to leave it in view, which is no time to read them either. Returns whether what is drawn changed.
   */
  tick(dt: number, covered: boolean, thin = false): boolean {
    const was = this.view;
    if (covered !== this.covered) {
      this.covered = covered;
      if (this.now) {
        if (covered && this.shown >= READ) this.next();
        else if (!covered) this.start(this.now);
      }
    } else if (!covered && this.now) {
      if (thin && this.thinned < THIN) this.thinned += dt;
      else this.shown += dt;
      if (this.shown >= this.hold) this.next();
    }
    const is = this.view;
    return was?.at !== is?.at || was?.out !== is?.out;
  }

  clear() {
    this.now = null;
    this.wait = [];
    this.shown = 0;
  }

  private start(b: Omit<Banner, "at" | "out">) {
    this.now = b;
    this.shown = 0;
    this.thinned = 0;
    this.at++;
  }
  private next() {
    const b = this.wait.shift();
    if (b) this.start(b);
    else this.now = null;
  }
  private enqueue(b: Omit<Banner, "at" | "out">) {
    if (this.wait.some((x) => x.title === b.title && x.sub === b.sub)) return;
    const i = this.wait.findIndex((x) => rank(x) < rank(b));
    this.wait.splice(i < 0 ? this.wait.length : i, 0, b);
    this.wait.length = Math.min(this.wait.length, QUEUE);
  }
}
