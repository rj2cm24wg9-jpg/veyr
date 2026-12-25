import { PLAY_ITEMS } from "../game/data/items.ts";

/** Hover title and accessible name for the thorn-maul drawing.
 *  The picture is the item, so the words are its catalogue name. */
export function thornMaulIconLabel(): string {
  return PLAY_ITEMS["wpn_bram_maul"].name;
}
