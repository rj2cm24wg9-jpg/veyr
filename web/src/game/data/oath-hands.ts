/**
 * Bram's oath: where the road from Cookie to Bram is written in the world. Plain numbers only, so the quest
 * table, the prop module (play/oathgrove.ts) and the tests all read the same places.
 *
 * Three stone hands stand along the old shrine path. Each carries a sign on its plinth and turns by an eighth;
 * it locks when it points at what the sign names. One bar runs under the path, so they lock in order.
 */
export type OathHand = {
  /** the world flag its lock sets (data/world.ts WORLD_FLAGS) */
  flag: string;
  /** the flag that frees it */
  needs: string;
  mesh: string;
  sign: string;
  x: number;
  z: number;
  /** eighths of a turn from north, clockwise on the compass: how it is found, and where it locks */
  start: number;
  home: number;
};

export const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"] as const;

export const OATH_HANDS: readonly OathHand[] = [
  { flag: "hand_castle", needs: "cookie", mesh: "hand_castle", sign: "castle", x: 9, z: 110.2, start: 5, home: 0 },
  { flag: "hand_mine", needs: "hand_castle", mesh: "hand_mine", sign: "pick", x: 18, z: 104.4, start: 0, home: 3 },
  { flag: "hand_kennel", needs: "hand_mine", mesh: "hand_kennel", sign: "paw", x: 27, z: 107.5, start: 6, home: 1 },
];

/** The great oak the belt is grown into, and the side of it the buckle is on (towards the shrine path). */
export const OATH_OAK = { x: 28, z: 142, yaw: Math.PI, lift: 1.7, flag: "bram_belt", needs: "hand_kennel" } as const;
/** Where you stand to read the buckle: clear of the trunk's own collider and its roots. */
export const OATH_BUCKLE = { x: 28, z: 137.2, r: 3 } as const;

/** The waystone by the Green Gate, north of the road, facing whoever comes off the bridge. */
export const OATH_STONE = { x: 97.5, z: 5.2, yaw: -2.5 } as const;

/** Lamps the villagers set along the way to the grove once the Warden has fallen. */
export const GROVE_LAMPS: readonly { x: number; z: number }[] = [
  { x: 1.6, z: 101.6 }, { x: 8.4, z: 107.9 }, { x: 11.6, z: 103.4 }, { x: 15.4, z: 110.6 },
  { x: 21.4, z: 107.4 }, { x: 23.2, z: 113.2 }, { x: 28.6, z: 109.6 }, { x: 29.4, z: 115.4 },
];

export const OATH_WORDS = {
  stoneBefore: ["A belt is carved right round the stone, with a buckle on the road side. Over it, an open hand.", "The letters under it are worn. HOLD THE ROAD, and a name you can't make out."],
  stoneAfter: ["A belt is carved right round the stone, with a buckle on the road side. Over it, an open hand.", "The gate's three notes are still in the rock. Behind you, over the river, the forest answers them.", "HOLD THE ROAD. The name is worn away. The Castellan in Harrenvale might know the buckle."],
  buckle: ["The bark has drawn back. A warden's belt goes right round the oak, and the tree has grown through every hole of it.", "The buckle is as wide as your chest. There is a name on it, cut deep: BRAM.", "Under it, smaller: I was told to close the road. There were people on it.", "Three notes, close by. From the ring of old stones, east of here."],
  print: "A child's hand, in chalk. The same hand that is all over the nursery wall.",
  stiff: "It won't turn. Something under the path is still holding it.",
} as const;
