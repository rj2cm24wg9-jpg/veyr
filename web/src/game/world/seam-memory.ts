/**
 * When each seam was broken, kept with the character on this device, so a reload finds its sprouts where they were.
 * Only a picture: the realm decides when a seam returns, and a lost or wrong note costs nothing but the sprouts' place.
 */
import { SEAM_RESPAWN_SECONDS } from "../data/mining.ts";

const GRACE = 10; // the realm's clock and this one may differ a little
const key = () => {
  try { return "veyrmarch.seams." + (localStorage.getItem("veyrmarch.char") ?? "local"); } catch { return ""; }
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
}

/** Seconds since this character broke the seam here, or null when that is not known. */
export function sinceBreak(id: string, at = Date.now()): number | null {
  const t = read(at)[id];
  return t === undefined ? null : (at - t) / 1000;
}
