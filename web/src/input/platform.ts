// How this device plays: with touch controls, on an Xbox and a television, or at a computer. It is a device
// setting (localStorage), never part of a character or world, so an Xbox's choices cannot reach an iPhone.

export const PLATFORMS = ["mobile", "xbox", "desktop"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_LABEL: Record<Platform, string> = { mobile: "Mobile", xbox: "Xbox", desktop: "Computer" };

/** The browser cannot tell the consoles apart (a Series X can call itself an Xbox One), so the player says. */
export const CONSOLES = ["seriesx", "seriess", "one"] as const;
export type Console = (typeof CONSOLES)[number];
export const CONSOLE_LABEL: Record<Console, string> = { seriesx: "Series X", seriess: "Series S", one: "Xbox One" };

export type Tv = {
  console: Console;
  /** HUD and menu size, how solid the HUD is, and the edge kept clear for the television, in % */
  size: number; opacity: number; margin: number;
  /** drawn 3D resolution, in %, separate from the size of the interface */
  scale: number;
  /** lower the drawn resolution for a while when frames run late */
  dynamic: boolean;
  /** frames a second at most; 0 leaves it to the browser */
  cap: 0 | 30;
};
export const TV_RANGES = { size: [75, 135], opacity: [40, 100], margin: [0, 8], scale: [50, 100] } as const;

/** Starting points, on the cautious side until each console has been measured. Targets, not promises. */
export const PRESETS: Record<Console, { quality: "low" | "medium" | "high"; scale: number; cap: 0 | 30 }> = {
  seriesx: { quality: "high", scale: 100, cap: 0 },
  seriess: { quality: "medium", scale: 100, cap: 0 },
  one: { quality: "low", scale: 85, cap: 30 },
};
export const TV_DEFAULTS: Tv = { console: "seriess", size: 100, opacity: 100, margin: 3, scale: 100, dynamic: true, cap: 0 };

/** The most pixels drawn at each quality in Xbox mode: about 900p, 1080p and 1440p, whatever the television. */
export const PIXELS: Record<"low" | "medium" | "high", number> = { low: 1600 * 900, medium: 1920 * 1080, high: 2560 * 1440 };

export const parsePlatform = (raw: unknown): Platform | null => ((PLATFORMS as readonly unknown[]).includes(raw) ? (raw as Platform) : null);

export function parseTv(raw: string | null): Tv {
  const out: Tv = { ...TV_DEFAULTS };
  try {
    const v = JSON.parse(raw ?? "{}") as Record<string, unknown>;
    if ((CONSOLES as readonly unknown[]).includes(v?.console)) out.console = v.console as Console;
    for (const k of Object.keys(TV_RANGES) as (keyof typeof TV_RANGES)[]) {
      const n = v?.[k];
      if (typeof n === "number" && Number.isFinite(n)) out[k] = Math.min(TV_RANGES[k][1], Math.max(TV_RANGES[k][0], n));
    }
    if (typeof v?.dynamic === "boolean") out.dynamic = v.dynamic;
    if (v?.cap === 0 || v?.cap === 30) out.cap = v.cap;
  } catch {
    /* the defaults */
  }
  return out;
}

/** What to suggest on the first visit. Only a suggestion: the player always chooses. */
export function recommend(d: { ua: string; coarse: boolean; pad: boolean }): Platform {
  if (/\bXbox\b/i.test(d.ua)) return "xbox";
  if (/iPhone|iPad|iPod|Android/i.test(d.ua) || d.coarse) return "mobile";
  return d.pad ? "xbox" : "desktop";
}

/** Interface zoom on a television: a 600 px tall layout fills the screen, so text is readable from the sofa. */
export const tvZoom = (width: number, height: number, size: number) =>
  Math.round(Math.min(width / 1067, height / 600) * (size / 100) * 1000) / 1000;

/** Pixel ratio for the 3D view: the usual one, held to a pixel budget, then scaled. */
export function renderRatio(base: number, w: number, h: number, budget: number, scale: number) {
  return Math.min(base, Math.sqrt(budget / Math.max(1, w * h))) * scale;
}

/** Steps the drawn resolution between 60% and 100% to hold a frame rate. Slow to act: each step rebuilds the view. */
export class DynamicScale {
  value = 1;
  private t = 0;
  private n = 0;
  private good = 0;
  /** `real` is the last frame's length in seconds. True when the scale has just changed. */
  step(real: number, target: number): boolean {
    if (real > 0.5) return false; // a pause or a load, not a slow frame
    this.t += real;
    this.n++;
    if (this.t < 2) return false;
    const fps = this.n / this.t;
    this.t = this.n = 0;
    if (fps < target * 0.85) {
      this.good = 0;
      if (this.value <= 0.6) return false;
      this.value = Math.max(0.6, Math.round((this.value - 0.1) * 100) / 100);
      return true;
    }
    this.good = fps > target * 0.96 ? this.good + 1 : 0;
    if (this.good < 5 || this.value >= 1) return false;
    this.good = 0;
    this.value = Math.min(1, Math.round((this.value + 0.05) * 100) / 100);
    return true;
  }
}

// ------------------------------------------------------------------ this device

const KEY = "veyrmarch.platform";
const TV_KEY = "veyrmarch.tv";
const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const put = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage may be off: the choice still holds for this visit */
  }
};
let current: Platform | null = parsePlatform(get(KEY));
let tvNow: Tv = parseTv(get(TV_KEY));
const watchers = new Set<() => void>();
export const platform = () => current;
export const isXbox = () => current === "xbox";
export const tv = () => tvNow;
export function onPlatform(fn: () => void) {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}

/** Graphics quality is kept apart for each way of playing, so trying Xbox mode on a phone does not lose the phone's. */
export function choosePlatform(next: Platform, setQuality: (q: "low" | "medium" | "high") => void) {
  const quality = get("veyrmarch.quality");
  if (current && current !== next && quality) put(`veyrmarch.quality.${current}`, quality);
  if (current !== next) {
    const kept = get(`veyrmarch.quality.${next}`);
    if (kept === "low" || kept === "medium" || kept === "high") setQuality(kept);
    else if (next === "xbox") setQuality(PRESETS[tvNow.console].quality);
  }
  current = next;
  put(KEY, next);
  applyPlatform();
}

export function saveTv(change: Partial<Tv>) {
  tvNow = parseTv(JSON.stringify({ ...tvNow, ...change }));
  put(TV_KEY, JSON.stringify(tvNow));
  applyPlatform();
}
export function chooseConsole(which: Console, setQuality: (q: "low" | "medium" | "high") => void) {
  const { quality, scale, cap } = PRESETS[which];
  saveTv({ console: which, scale, cap });
  setQuality(quality);
}

/** Writes the choice to <html> for the stylesheet. Touch and computer play set nothing: they look as they always have. */
export function applyPlatform(root: HTMLElement = document.documentElement) {
  const vars = ["--tv-zoom", "--tv-opacity", "--sat", "--sab", "--sal", "--sar"];
  if (current === "xbox") {
    const zoom = tvZoom(innerWidth, innerHeight, tvNow.size);
    root.dataset.platform = "xbox";
    root.style.setProperty("--tv-zoom", String(zoom));
    root.style.setProperty("--tv-opacity", String(tvNow.opacity / 100));
    // the notch insets every part of the HUD already keeps clear of, used here for the television's edge
    const y = `${Math.round((innerHeight * tvNow.margin) / 100 / zoom)}px`, x = `${Math.round((innerWidth * tvNow.margin) / 100 / zoom)}px`;
    for (const [k, v] of [["--sat", y], ["--sab", y], ["--sal", x], ["--sar", x]]) root.style.setProperty(k, v);
  } else {
    delete root.dataset.platform;
    for (const v of vars) root.style.removeProperty(v);
  }
  for (const w of watchers) w();
}
