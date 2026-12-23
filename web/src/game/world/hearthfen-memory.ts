/** What the market remembers over a reload, kept with the character on this device as the seam notes are. Only a
 * picture and a chore: the realm owns every coin and item, and a lost or wrong note costs nothing. */
import { whose } from "./seam-memory.ts";

const key = () => `veyrmarch.market.${whose()}`;
type Note = { at: number; v: unknown };
const read = (): Record<string, Note> => {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(key()) ?? "{}");
    return all && typeof all === "object" ? (all as Record<string, Note>) : {};
  } catch { return {}; }
};

export function note(part: string, v: unknown) {
  try { localStorage.setItem(key(), JSON.stringify({ ...read(), [part]: { at: Date.now(), v } })); } catch { /* storage unavailable */ }
}

/** What was noted and how long ago, or nothing: a note from the future tells nothing. */
export function recall(part: string): { v: Record<string, unknown>; age: number } | undefined {
  const n = read()[part], age = Date.now() - (n?.at ?? NaN);
  return age >= -5000 && n.v && typeof n.v === "object" ? { v: n.v as Record<string, unknown>, age } : undefined;
}
