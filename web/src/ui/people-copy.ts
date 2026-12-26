import type { PersonId } from "../game/cast";

/**
 * What the choice says of each of the five. Skin, hair colour and coat are the player's to change, so no line names a
 * colour; and since all five play alike, no line promises anything a fight could tell.
 */
export const PERSON: Record<PersonId, { short: string; name: string; role: string; line: string }> = {
  hallam: {
    short: "Hallam", name: "Ser Hallam Voss", role: "Knight of the Ashen Seal",
    line: "The seal is broken and the order is gone. He kept the oath and let the razor go.",
  },
  edric: {
    short: "Edric", name: "Edric Fenwood", role: "Ranger of the Mire",
    line: "Nobody cuts hair in the Mire. He walked out wet to the knee and called it a good year.",
  },
  aldric: {
    short: "Aldric", name: "Aldric Thane", role: "The Veteran",
    line: "The scar is older than most of the watch. The man who gave it got no older.",
  },
  corin: {
    short: "Corin", name: "Corin Vale", role: "The Wanderer",
    line: "He keeps his hair short and his answers shorter. Ask where he is from and he looks at the road.",
  },
  isolde: {
    short: "Isolde", name: "Isolde of the Marches", role: "The Shieldmaiden",
    line: "Three brothers went south and one shield came home. She did not hang it up.",
  },
};
