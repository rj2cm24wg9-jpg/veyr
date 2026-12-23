/**
 * When each seam was broken and where it was struck, kept with the character on this device, so a reload finds its
 * sprouts and its wound where they were.
 * Only a picture: the realm decides when a seam returns, and a lost or wrong note costs nothing but the sprouts' place.
 */
import { SEAM_RESPAWN_SECONDS } from "../data/mining.ts";

const GRACE = 10; // the realm's clock and this one may differ a little
/** Whose notes these are: the character being played. */
export const whose = () => { try { return localStorage.getItem("veyrmarch.char") ?? "local"; } catch { return ""; } };
const key = (what = "seams") => {
  try { return `veyrmarch.${what}.` + (localStorage.getItem("veyrmarch.char") ?? "local"); } catch { return ""; }
};

function read(at: number): Record<string, number> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key()) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    // a note past its respawn, or from the future, tells nothing
    return Object.fromEntries(Object.entries(saved).filter(([, t]) => typeof t === "number" && at >= t && at - t < (SEAM_RESPAWN_SECONDS + GRACE) * 1000));
  } catch { return {}; }
}

/** The seam broke now. */
export function noteBreak(id: string, at = Date.now()) {
  try { localStorage.setItem(key(), JSON.stringify({ ...read(at), [id]: at })); } catch { /* storage unavailable */ }
  const all = wounds();
  if (all[id]) keep({ ...all, [id]: { ...all[id], broke: at } });
}

/** Seconds since this character broke the seam here, or null when that is not known. */
export function sinceBreak(id: string, at = Date.now()): number | null {
  const t = read(at)[id];
  return t === undefined ? null : (at - t) / 1000;
}

/** Where the spoil tub stands along the rails, the seam it is there for, and the ore each load in it came with (seam-tub.ts).
 *  `heap` is the one at the deep tip, `upper` the one in the galleries, which older notes do not have. */
export type TubNote = { z: number; face?: number; loads: string[]; heap: string[]; upper: string[] };
export function noteTub(note: TubNote) {
  try { localStorage.setItem(key("tub"), JSON.stringify(note)); } catch { /* storage unavailable */ }
}
export function tubNote(): TubNote | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key("tub")) ?? "null") as TubNote | null, words = (a: unknown) => (Array.isArray(a) ? a.filter((o) => typeof o === "string") : []);
    return saved && Number.isFinite(saved.z) && Array.isArray(saved.loads) ? { z: saved.z, ...(Number.isFinite(saved.face) && { face: saved.face }), loads: words(saved.loads), heap: words(saved.heap), upper: words(saved.upper) } : null;
  } catch { return null; }
}

type Point = [number, number, number];
/** Where the seam was struck, and when it broke, if it has. */
type Wound = { at: Point; broke?: number };
function wounds(): Record<string, Wound> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key("wounds")) ?? "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved as Record<string, Wound> : {};
  } catch { return {}; }
}
const keep = (all: Record<string, Wound>) => { try { localStorage.setItem(key("wounds"), JSON.stringify(all)); } catch { /* storage unavailable */ } };

/** The seam was first struck here, in the rock's own space. */
export const noteWound = (id: string, at: Point) => keep({ ...wounds(), [id]: { at: at.map((v) => +v.toFixed(3)) as Point } });

/** The seam is whole again: its next wound is a new one. */
export function forgetWound(id: string) {
  const { [id]: gone, ...rest } = wounds();
  if (gone) keep(rest);
}

/** The wound noted for a seam, unless the seam has broken and returned since. */
export function woundOf(id: string, now = Date.now()): Point | null {
  const w = wounds()[id];
  if (!Array.isArray(w?.at) || w.at.length !== 3 || !w.at.every(Number.isFinite)) return null;
  return w.broke !== undefined && !(now - w.broke < (SEAM_RESPAWN_SECONDS + GRACE) * 1000) ? null : w.at;
}
