import type { Look } from "./look.ts";

/**
 * The five people a player can be. Appearance only: every one of them fights, levels and wears armour alike.
 *
 * The realm keeps a look as six small numbers and drops anything else, so who someone is is read from their build, hair and
 * beard and needs no field of its own: every look ever saved is one of the five, on every device and for every other player.
 * A code must name the same person with its `beard` missing: an older realm does not send that number back.
 */
export type PersonId = "hallam" | "edric" | "aldric" | "corin" | "isolde";

/** What choosing each of them saves. Build, hair and beard say who; skin, hair colour and coat are their own to change. */
export const CAST: Record<PersonId, Look> = {
  hallam: { body: 1, hair: 0, beard: 0, skin: 1, hairColor: 1, coat: 0 },
  edric: { body: 2, hair: 2, beard: 1, skin: 0, hairColor: 2, coat: 1 },
  aldric: { body: 2, hair: 0, beard: 1, skin: 1, hairColor: 5, coat: 5 },
  corin: { body: 0, hair: 1, beard: 0, skin: 2, hairColor: 0, coat: 2 },
  isolde: { body: 0, hair: 2, beard: 0, skin: 0, hairColor: 4, coat: 3 },
};
export const PEOPLE = Object.keys(CAST) as PersonId[];

/** Who a look is. Other players' looks arrive unchecked, so anything at all gives an answer. */
export function personOf(look: Partial<Look> | null | undefined): PersonId {
  const { body, hair, beard } = look ?? {};
  if (body === 0) return hair === 2 && beard !== 1 ? "isolde" : "corin";
  if (hair === 2) return "edric";
  if (hair === 3) return "aldric";
  if (body === 2) return hair === 1 && beard !== 1 ? "hallam" : "aldric";
  return beard === 1 ? "aldric" : "hallam";
}
