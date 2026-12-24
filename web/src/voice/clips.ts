/**
 * VOICE-01: the recordings themselves. A clip is fetched when somebody is about to say it, a few at a time, and the
 * latest ones are kept decoded. Speech is never worth an error: a clip that is missing, slow or broken is silence, the
 * words are on screen either way, and it is asked for again the next time it is wanted, a little later.
 */

/** Decoded sound is large (a second is about 190 kB), so it is counted in seconds: roughly 17 MB of the latest lines. */
const KEEP_SECONDS = 90;
const AT_ONCE = 3;
const RETRY_MS = 20_000;

export interface ClipSource {
  fetch(url: string): Promise<{ ok: boolean; arrayBuffer(): Promise<ArrayBuffer> }>;
  decode(data: ArrayBuffer): Promise<AudioBuffer>;
  now(): number;
}

type Job = { file: string; done: (b: AudioBuffer | null) => void };

export class Clips {
  private readonly src: ClipSource;
  private readonly exts: readonly string[];
  /** in order of last use, oldest first */
  private readonly kept = new Map<string, AudioBuffer>();
  private readonly waiting = new Map<string, Promise<AudioBuffer | null>>();
  private readonly failed = new Map<string, number>();
  private queue: Job[] = [];
  private busy = 0;
  private seconds = 0;
  /** for tests and the debug hook */
  readonly stats = { fetched: 0, failed: 0 };

  constructor(src: ClipSource, exts: readonly string[]) {
    this.src = src;
    this.exts = exts;
  }

  /** The clip if it is ready this instant. */
  ready(file: string): AudioBuffer | null {
    const b = this.kept.get(file);
    if (!b) return null;
    this.kept.delete(file);
    this.kept.set(file, b);
    return b;
  }

  /** The clip, fetched now if need be; null when it cannot be had. `urgent` goes ahead of anything only being kept ready. */
  get(file: string, urgent = true): Promise<AudioBuffer | null> {
    const b = this.ready(file);
    if (b) return Promise.resolve(b);
    const w = this.waiting.get(file);
    if (w) {
      // it was only being kept ready, and now it is wanted: move it up
      const i = urgent ? this.queue.findIndex((j) => j.file === file) : -1;
      if (i > 0) this.queue.unshift(...this.queue.splice(i, 1));
      return w;
    }
    const until = this.failed.get(file);
    if (until !== undefined && this.src.now() < until) return Promise.resolve(null);
    const p = new Promise<AudioBuffer | null>((done) => {
      if (urgent) this.queue.unshift({ file, done });
      else this.queue.push({ file, done });
    });
    this.waiting.set(file, p);
    this.pump();
    return p;
  }

  /** Have these ready soon: the lines a conversation may come to. */
  want(files: readonly string[]): void {
    for (const f of files) if (!this.kept.has(f) && !this.waiting.has(f)) void this.get(f, false);
  }

  /** Drop what was only being kept ready (another conversation has begun). Whatever is already on its way still arrives. */
  forget(): void {
    const dropped = this.queue;
    this.queue = [];
    for (const j of dropped) {
      this.waiting.delete(j.file);
      j.done(null);
    }
  }

  private pump(): void {
    while (this.busy < AT_ONCE && this.queue.length) {
      const j = this.queue.shift()!;
      this.busy++;
      void this.load(j.file).then((b) => {
        this.busy--;
        this.waiting.delete(j.file);
        if (b) this.keep(j.file, b);
        else {
          this.stats.failed++;
          this.failed.set(j.file, this.src.now() + RETRY_MS);
        }
        j.done(b);
        this.pump();
      });
    }
  }

  private async load(file: string): Promise<AudioBuffer | null> {
    for (const ext of this.exts) {
      try {
        const r = await this.src.fetch(`${file}.${ext}`);
        if (!r.ok) continue;
        const b = await this.src.decode(await r.arrayBuffer());
        this.stats.fetched++;
        return b;
      } catch {
        // the next format, or silence
      }
    }
    return null;
  }

  private keep(file: string, b: AudioBuffer): void {
    this.failed.delete(file);
    this.kept.set(file, b);
    this.seconds += b.duration;
    for (const [f, old] of this.kept) {
      if (this.seconds <= KEEP_SECONDS || f === file) break;
      this.kept.delete(f);
      this.seconds -= old.duration;
    }
  }

  get held(): { clips: number; seconds: number; queued: number } {
    return { clips: this.kept.size, seconds: this.seconds, queued: this.queue.length + this.busy };
  }
}
