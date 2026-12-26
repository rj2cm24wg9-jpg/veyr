import { hotbarCount } from "./hotbarCount.ts";

/**
 * Tooltip for a filled hotbar slot.
 * A consumable at exactly one warns that it is the last. Every other name
 * is returned unchanged.
 */
export function hotbarSlotTitle(slot: { name: string; kind: string; count: number }): string {
  return hotbarCount(slot).last ? `${slot.name} — last one` : slot.name;
}
