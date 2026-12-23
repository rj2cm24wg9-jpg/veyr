// Bram's Thorn Maul as it looks in a hand, on a back and in Bram's own grip. Looks only: the item, its numbers and
// its saves are untouched. weapons.ts asks for it (scripts/thorn-maul/seam.mjs holds the exact lines).
import { facets, heldLook } from "./held-look.ts";
import { THORN_MAUL_LOW } from "./thorn-maul-low.ts";

export const THORN_MAUL_URL = "/models/shared_weapon_maul_thorn.glb";
/** The hand closes on the haft this far above its foot (metres). */
const GRIP = 0.2;

export const thornMaul = (full: boolean) => heldLook(facets(THORN_MAUL_LOW, "thorn-maul", GRIP), GRIP, full ? THORN_MAUL_URL : null);
