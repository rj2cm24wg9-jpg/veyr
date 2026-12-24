import { useCallback, useSyncExternalStore } from "react";

/**
 * How far this character has got with the noticeboard, kept on this device and never in the save:
 * "" not seen in the first loop, "new" in it, "read" has read the board, "over" read it again once Tanic was answered.
 * Old Penn's and Captain Bramble's errands have one more: "read" is picked on the board, the giver not spoken to yet.
 * So do Sera's wolves, Mara's copper and the sword once an early walk to the castle has taken them off the objective line (systems/lost-path.ts).
 * Sera's wolves, Mara's copper, the sword and the castle each keep their own entry: "new" under way, "done" answered (or made) and not yet acknowledged, "over" after that.
 * The first armour uses "new" for Sera still to be spoken to and "read" once she has been; "over" also means it was put back.
 */
export type BoardRead = "" | "new" | "read" | "done" | "over";
export const toyOf = (who: string) => `${who}.toy`;
export const shelterOf = (who: string) => `${who}.shelter`;
export const pickOf = (who: string) => `${who}.pick`;
export const dawnOf = (who: string) => `${who}.dawn`;
export const nightOf = (who: string) => `${who}.night`; // "read" once the night after supper has begun
export const wolvesOf = (who: string) => `${who}.wolves`;
export const copperOf = (who: string) => `${who}.copper`;
export const swordOf = (who: string) => `${who}.sword`;
export const capOf = (who: string) => `${who}.cap`;
export const castleOf = (who: string) => `${who}.castle`;
export const pennOf = (who: string) => `${who}.penn`;
export const brambleOf = (who: string) => `${who}.bramble`;
const key = (who: string) => `veyrmarch.board.${who}`;
const held = new Map<string, BoardRead>();
const ears = new Set<() => void>();

export function boardRead(who: string): BoardRead {
  let v = held.get(who);
  if (v === undefined) {
    try { v = (localStorage.getItem(key(who)) ?? "") as BoardRead; } catch { v = ""; }
    held.set(who, v);
  }
  return v;
}
export function markBoard(who: string, v: BoardRead) {
  if (boardRead(who) === v) return;
  held.set(who, v);
  try { localStorage.setItem(key(who), v); } catch { /* private mode: it lasts for this visit */ }
  for (const f of ears) f();
}
/** Opening the board: the first reading, or the one that closes the loop. */
export const nextRead = (was: BoardRead, answered: boolean): BoardRead => (answered ? (was === "" ? "" : "over") : "read");

const listen = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
export function useBoardRead(who: string) {
  const state = useSyncExternalStore(listen, () => boardRead(who));
  const mark = useCallback((v: BoardRead) => markBoard(who, v), [who]);
  return { state, mark };
}
