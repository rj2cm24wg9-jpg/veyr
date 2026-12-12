/**
 * Swapping between two weapons (CB-16, gameplay design §13.3): two quick slots, the main weapon and one
 * alternate of any family; a swap is a 0.3 s action, cancellable into a roll after 0.15 s. Pure rules,
 * read by `Game.ts` only behind `veyrmarch.ff.cb16` (off by default; flag off has no swap and no alternate).
 *
 * - The alternate is remembered as `alt_uid` (the uid of a stack in the bag). Equipping a new main weapon
 *   from the bag makes the one it replaces the alternate.
 * - A swap exchanges the two: the alternate becomes the main weapon and the old main the alternate.
 * - Nothing about either weapon changes (damage, stamina, movesets): swapping only costs `SWAP_TIME`.
 */
import { ITEMS } from "../../data/items.ts";

/** Seconds a swap takes: no attacking or blocking until it ends. */
export const SWAP_TIME = 0.3;
/** A roll may cancel the swap from this many seconds in. */
export const SWAP_CANCEL_AT = 0.15;

export type SwapStack = { uid: string; def: string; equipped: boolean };

const isMain = (s: SwapStack) => ITEMS[s.def]?.slot === "main" && ITEMS[s.def]?.kind === "weapon";

/** The equipped main-hand weapon's stack, if any. */
export const mainStack = (items: readonly SwapStack[]) => items.find((s) => s.equipped && isMain(s));

/** Is `altUid` still a main-hand weapon held in the bag and not the one in hand? */
export function altValid(items: readonly SwapStack[], altUid: string | null | undefined): boolean {
  if (!altUid) return false;
  const a = items.find((s) => s.uid === altUid);
  return !!a && isMain(a) && !a.equipped;
}

/**
 * What a swap does now: the stack to put in hand and the new alternate (the stack leaving the hand,
 * or null if the hand was empty). Null when there is no valid alternate to swap to.
 */
export function swapPlan(items: readonly SwapStack[], altUid: string | null | undefined): { equipUid: string; newAlt: string | null } | null {
  if (!altValid(items, altUid)) return null;
  return { equipUid: altUid as string, newAlt: mainStack(items)?.uid ?? null };
}

/** The alternate after equipping `uid` as the main weapon: the weapon it replaces, else the old alternate if still valid. */
export function altAfterEquip(items: readonly SwapStack[], equipUid: string, altUid: string | null | undefined): string | null {
  const target = items.find((s) => s.uid === equipUid);
  if (!target || !isMain(target) || target.equipped) return altValid(items, altUid) ? (altUid as string) : null;
  const prev = mainStack(items);
  return prev ? prev.uid : altValid(items, altUid) ? (altUid as string) : null;
}

/** May a roll start now, `elapsed` seconds into a swap (Infinity when none is under way)? */
export const rollAllowed = (elapsed: number) => elapsed >= SWAP_CANCEL_AT;
/** Is the swap still under way (no attacking or blocking)? */
export const swapping = (elapsed: number) => elapsed >= 0 && elapsed < SWAP_TIME;
