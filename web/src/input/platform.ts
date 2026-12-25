import { isQuality, storedChanges, storedQuality, type Gfx, type Quality, type Tier } from "../game/engine/gfx.ts";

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
  /** frames a second at most; 0 leaves it to the browser */
  cap: 0 | 30;
};
export const TV_RANGES = { size: [75, 135], opacity: [40, 100], margin: [0, 8] } as const;

/** Starting points, on the cautious side until each console has been measured. Targets, not promises. */
export const CONSOLE_GFX: Record<Console, { quality: Quality; own: Partial<Gfx>; cap: 0 | 30 }> = {
  seriesx: { quality: "high", own: {}, cap: 0 },
  seriess: { quality: "medium", own: {}, cap: 0 },
  one: { quality: "low", own: { scale: 0.85, adaptive: true }, cap: 30 },
};
export const TV_DEFAULTS: Tv = { console: "seriess", size: 100, opacity: 100, margin: 3, cap: 0 };

/** The most pixels drawn at each quality in Xbox mode: about 900p, 1080p and 1440p, whatever the television. */
export const PIXELS: Record<Tier, number> = { low: 1600 * 900, medium: 1920 * 1080, high: 2560 * 1440 };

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

/** Pixel ratio for the 3D view: the usual one, held to a pixel budget. */
export const tvRatio = (base: number, w: number, h: number, budget: number) => Math.min(base, Math.sqrt(budget / Math.max(1, w * h)));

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

type SetGfx = { setQuality: (q: Quality) => void; setGfx: (own: Partial<Gfx>) => void };
const useGfx = (api: SetGfx, q: Quality, own: Partial<Gfx>) => {
  api.setQuality(q);
  if (Object.keys(own).length) api.setGfx(own);
};

/** Graphics settings are kept apart for each way of playing, so trying Xbox mode on a phone does not lose the phone's. */
export function choosePlatform(next: Platform, api: SetGfx) {
  if (current !== next) {
    const store = { getItem: get, setItem: put };
    const quality = storedQuality(store);
    if (current && quality) put(`veyrmarch.gfx.${current}`, JSON.stringify({ quality, own: storedChanges(store) }));
    let kept: { quality?: unknown; own?: Partial<Gfx> } = {};
    try {
      kept = JSON.parse(get(`veyrmarch.gfx.${next}`) ?? "{}") ?? {};
    } catch {
      /* none kept */
    }
    if (isQuality(kept.quality)) useGfx(api, kept.quality, kept.own ?? {});
    else if (next === "xbox") useGfx(api, CONSOLE_GFX[tvNow.console].quality, CONSOLE_GFX[tvNow.console].own);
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
export function chooseConsole(which: Console, api: SetGfx) {
  const { quality, own, cap } = CONSOLE_GFX[which];
  saveTv({ console: which, cap });
  useGfx(api, quality, own);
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
