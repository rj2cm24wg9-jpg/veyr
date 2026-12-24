/**
 * Which parts of a person and of their armour are drawn together. Bodies and suits are modelled in numbered sections
 * (tools/asset-pipeline/characters): what a piece covers is left out altogether, so nothing can poke through it and nothing
 * hidden is paid for. This table is the whole rule: a new suit needs a letter here and no other code.
 */
export type SuitId = "leather" | "iron" | "steel" | "hound" | "grave" | "bk" | "bronze" | "silver" | "gilded";

type Suit = {
  id: SuitId;
  /** the helm hides the whole face */
  closed?: boolean;
  /** the leg piece ends in plate down to the ankle */
  greaves?: boolean;
  /** the boots reach to the knee */
  tall?: boolean;
  /** the breastplate closes round the throat, so that under a closed helm no neck shows */
  gorget?: boolean;
};
export const SUITS: Record<string, Suit> = {
  l: { id: "leather", tall: true },
  i: { id: "iron", greaves: true },
  s: { id: "steel", greaves: true, closed: true, gorget: true },
  h: { id: "hound", tall: true },
  g: { id: "grave", greaves: true, closed: true, gorget: true },
  b: { id: "bk", greaves: true, closed: true, gorget: true },
  z: { id: "bronze", greaves: true },
  v: { id: "silver", greaves: true },
  o: { id: "gilded", greaves: true },
};

/** Sections of a body: skin, clothes, and what is on the hair mesh. */
export const BODY = { face: 0, scalp: 1, forearm: 2, hand: 3, eyes: 4, neck: 5, tunic: 10, sleeve: 11, cuffed: 12, belt: 13, thigh: 30, shin: 31, knee: 32, shaft: 40, foot: 41, hair: 50, beard: 51, brows: 52, lashes: 53 } as const;
/** The sections of a suit that each slot brings. */
export const SLOT_SECTIONS = [[0], [10, 11, 12], [20, 21], [30, 31], [40, 41]] as const;

export type Cut = { body: number[]; hair: number[]; suits: { id: SuitId; sections: number[] }[]; circlet: boolean };

/** `code`: five letters, head chest hands legs feet (play/wardrobe.ts); anything unknown is an empty slot. */
export function cutFor(code: string): Cut {
  const [head, chest, hands, legs, feet] = [0, 1, 2, 3, 4].map((i) => SUITS[code[i]] as Suit | undefined);
  const B = BODY, body: number[] = [B.cuffed], hair: number[] = [];
  if (!head?.closed || !chest?.gorget) body.push(B.neck);
  if (!head?.closed) {
    body.push(B.face, B.scalp, B.eyes);
    hair.push(B.beard, B.brows, B.lashes);
  }
  if (!head) hair.push(B.hair);
  if (!chest) body.push(B.tunic, B.sleeve, B.belt);
  if (!hands) body.push(B.hand, B.forearm);
  if (!legs) body.push(B.thigh);
  // breeches stop at the knee: the trousers and boots below them are the wearer's own unless a tall boot covers them
  if (!legs?.greaves) body.push(B.knee, ...(feet?.tall ? [] : [B.shin]));
  // a plate shoe is strapped over the boot, a tall boot replaces it, and greaves close over it
  if (!legs?.greaves && !feet?.tall) body.push(B.shaft);
  if (!feet) body.push(B.foot);
  const suits = new Map<SuitId, number[]>();
  [head, chest, hands, legs, feet].forEach((s, i) => s && suits.set(s.id, [...(suits.get(s.id) ?? []), ...SLOT_SECTIONS[i]]));
  return { body, hair, suits: [...suits].map(([id, sections]) => ({ id, sections })), circlet: code[0] === "c" };
}
