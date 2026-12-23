import type { ZoneId } from "./zones.ts";

/**
 * Quests are data. Each step is one checkable condition; the server checks it again before a
 * step advances and pays the reward exactly once. Shared with the server (vm_quests is seeded
 * from this file).
 *
 * Step kinds:
 *   talk   speak to `npc` (the client reports it)
 *   cflag  a character flag the story sets (talked to Tanic, learned Ember)
 *   have   carry `n` of `item` (`a|b|c` accepts any of them)
 *   give   hand `n` of `item` to `npc` (they are taken)
 *   kill   kill `n` of `kind` after the step begins
 *   reach  stand in `zone` (within `r` of x, z when given)
 *   flag   the world has `flag` set (doors, gates, bosses)
 *   boss   you were paid for `boss` in this world
 *   level  reach level `n`
 */

export type StepKind = "talk" | "cflag" | "have" | "give" | "kill" | "reach" | "flag" | "boss" | "level";

export type QuestStep = {
  k: StepKind;
  text: string;
  sub: string;
  npc?: string;
  flag?: string;
  item?: string;
  n?: number;
  kind?: string;
  boss?: string;
  zone?: ZoneId;
  x?: number;
  z?: number;
  r?: number;
  /** what the NPC says as a talk or give step is completed */
  lines?: string[];
};

export type QuestDef = {
  id: string;
  name: string;
  /** main story quests start on their own when the one before is done */
  main: boolean;
  giver: string;
  /** what the giver says when offering it */
  offer: string[];
  /** what the giver says when it is done */
  thanks: string[];
  requires: string[];
  level: number;
  /** Requires the same realm content as the Chapter II roads. */
  chapter?: 2;
  /**
   * A party mission: taking it gives it to the party, a step one member passes is passed for all
   * on that step, and each is paid once (server/schema.sql, vm_quest). Only for side work whose
   * steps ask nothing personal (no give, have or cflag step); the main road is each player's own.
   */
  shared?: boolean;
  /** a world flag the giver sets when the quest starts (the Castellan's writ opens the causeway) */
  startFlag?: string;
  /**
   * Quests this one refuses once taken or finished (the Ashenhollow branch: taking the
   * truth closes the mercy, and the other way round). Client-enforced only — the server
   * has no choice op, and the client is the only caller of vm_quest 'start'.
   */
  excludes?: string[];
  steps: QuestStep[];
  rewards: { xp: number; crowns: number; items: [string, number][] };
};

/** What counts as "an edge" for The Bell Rang. The client's Tanic, castle door and objective line use the same list (rules.ts holdsEdge), so a step the server passes is never refused by the story. */
export const EDGE_ITEMS = ["wpn_stone_knife", "wpn_copper_sword", "wpn_iron_sword", "wpn_iron_axe", "wpn_iron_mace", "wpn_iron_spear", "wpn_steel_sword", "wpn_steel_dagger", "wpn_steel_greatsword", "wpn_cookie_blade", "wpn_smacko"] as const;
const EDGE = EDGE_ITEMS.join("|");

export const QUESTS: QuestDef[] = [
  // ------------------------------------------------------------ the main road
  {
    id: "q_bell", name: "The Bell Rang", main: true, giver: "tanic", requires: [], level: 1,
    offer: [], thanks: [],
    steps: [
      { k: "cflag", flag: "talked", npc: "tanic", text: "Speak to Tanic", sub: "Workshop lane, west of the bell" },
      { k: "have", item: EDGE, n: 1, text: "Make an edge", sub: "Two flint and a stick make a Stone Knife. Bag → Craft." },
      { k: "cflag", flag: "ember", npc: "tanic", text: "Show Tanic your knife", sub: "Workshop lane" },
    ],
    rewards: { xp: 80, crowns: 10, items: [] },
  },
  {
    id: "q_cookie", name: "Caller Cookie", main: true, giver: "tanic", requires: ["q_bell"], level: 1,
    offer: [], thanks: [],
    steps: [
      { k: "reach", zone: "castle", text: "Find Cookie's Castle", sub: "North through the Giant Forest, up the hill" },
      { k: "flag", flag: "slab", text: "Move the brass weight", sub: "Push it onto the plate, or heave it" },
      { k: "flag", flag: "nursery", text: "Silence the rocking horse", sub: "The toy gallery" },
      { k: "boss", boss: "cookie", text: "Defeat Cookie", sub: "The nursery courtyard. Dodge the bow." },
    ],
    rewards: { xp: 250, crowns: 40, items: [] },
  },
  {
    id: "q_gate", name: "The Green Gate", main: true, giver: "tanic", requires: ["q_cookie"], level: 1,
    offer: [], thanks: [],
    steps: [
      { k: "flag", flag: "gate", text: "Take the Core to the Green Gate", sub: "East of Hearthfen, over the Broken Kingsbridge" },
      { k: "reach", zone: "kingdom", x: -40, z: 0, r: 40, text: "Walk the Kingsroad to Harrenvale", sub: "East through the barricade, then the wheat" },
      {
        k: "talk", npc: "voss", text: "Speak to Castellan Voss", sub: "His hall at the top of Harrenvale",
        lines: [
          "That gate has been shut for thirty years. You open it with a toy's heart in your hand, and you look younger than the hinges.",
          "So the caller is quiet. Good. When the seal broke it gave three notes. My wall heard them. So did something else. The forest gave them back.",
        ],
      },
    ],
    rewards: { xp: 200, crowns: 60, items: [["cons_draught", 1]] },
  },
  {
    id: "q_collar", name: "The Red Collar", main: true, giver: "elspeth", requires: ["q_gate"], level: 5,
    offer: [
      "You came in over the Kingsroad. Did you hear barking, up in the north woods?",
      "There was a dog. A black cocker, a red collar. The royal kennels took him for the hunt and something got into the kennels.",
      "He was not mine. He was never mine. Bring the collar back, if you find it.",
    ],
    thanks: ["That's his collar. That's his tag.", "He was a good dog. He was always a good dog.", "Take this. It's his bell. Hounds remember it."],
    steps: [
      { k: "reach", zone: "hunt", text: "Go north to the King's Hunting Grounds", sub: "Through Harrenvale's north gate, up the hunters' road" },
      { k: "reach", zone: "kennel", text: "Find the Royal Kennels", sub: "A cave mouth in Blackwood, north of the lodge" },
      { k: "kill", kind: "kennelmaster", n: 1, text: "Defeat the Kennelmaster", sub: "He keeps the inner gate" },
      { k: "boss", boss: "boe", text: "Face Boe", sub: "The kennel-cave. Don't greed the lick." },
      { k: "give", item: "key_red_collar", n: 1, npc: "elspeth", text: "Return the collar to Elspeth", sub: "Her house by Harrenvale's west wall" },
    ],
    rewards: { xp: 600, crowns: 150, items: [["trk_hound_bell", 1]] },
  },
  {
    id: "q_causeway", name: "The Causeway", main: true, giver: "voss", requires: ["q_collar", "q_oath"], level: 8, startFlag: "causeway",
    offer: [
      "The kennels were the King's. The man who emptied them was a captain of the March: Finlay. The ledger has his name.",
      "He holds the Black Keep, south across the Mire. I will break my own seal on the causeway. Do not make me regret wax.",
      "Find Mother Phem in Drear. She knows the water better than the water does.",
    ],
    thanks: ["Phem sent word. You're still breathing. Good."],
    steps: [
      { k: "reach", zone: "mire", text: "Take the causeway into the Dark Mire", sub: "South through Harrenvale's lower gate" },
      { k: "talk", npc: "phem", text: "Find Mother Phem", sub: "Drear, the stilt hamlet" },
      { k: "give", item: "herb_rotcap", n: 3, npc: "phem", text: "Bring Mother Phem three rotcap", sub: "It grows on what drowned" },
      { k: "kill", kind: "drowned", n: 4, text: "Lay four of the drowned to rest", sub: "They walk the boardwalks at every hour" },
      { k: "talk", npc: "phem", text: "Return to Mother Phem", sub: "Drear" },
    ],
    rewards: { xp: 700, crowns: 200, items: [["cons_rot_tonic", 3]] },
  },
  {
    id: "q_keep", name: "The Black Keep", main: true, giver: "phem", requires: ["q_causeway"], level: 10,
    offer: [
      "Finlay. Stocky, blonde, angry. He walked into that keep in black armour and never came out.",
      "He says a thing to people before he kills them. Get out of the circle when he says it.",
    ],
    thanks: [],
    steps: [
      { k: "reach", zone: "keep", text: "Cross to the Black Keep", sub: "The island at the Mire's south end" },
      { k: "kill", kind: "black_guard", n: 3, text: "Break the Keep's guard", sub: "Outer bailey and courtyard" },
      { k: "reach", zone: "keep", x: 0, z: 100, r: 14, text: "Climb to the throne", sub: "Through the crypt, past the throne room" },
      { k: "boss", boss: "finlay", text: "Defeat Finlay", sub: "The broken ring. Leave the circle when he speaks." },
    ],
    rewards: { xp: 1200, crowns: 400, items: [] },
  },

  // ------------------------------------------------------------ side roads
  {
    // the road from Cookie to Bram: not on the main road (Bram stays optional) and first among Voss's own work
    id: "q_bram", shared: true, name: "Hold the Road", main: false, giver: "voss", requires: ["q_gate"], level: 2,
    offer: [
      "There's a stone by the gate with a belt cut round it. I know the buckle. It was Bram's. He was my warden on the forest road.",
      "I ordered him to close it behind the last household. He never came back to say he had.",
      "He set three stone hands on the shrine path, for people walking at night. A castle, a pick and a paw. Someone has turned them all wrong. Point each one at what it's named for.",
    ],
    thanks: [
      "Two toll receipts, both paid by him. And a pit tally. So he held it open until they were all through. I had him down as a deserter.",
      "Three notches on the tally. That's a winch, in the old cut under Harrenvale. Lanternvein. Ask Holt the way in. He won't like it.",
      "Hearthfen has started leaving lamps on the path to the grove. I'll see they have oil.",
    ],
    steps: [
      { k: "flag", flag: "hand_castle", zone: "over", x: 9, z: 110.2, text: "Turn the castle hand", sub: "Giant Forest, on the shrine path. Point it at Cookie's Castle, up the hill to the north." },
      { k: "flag", flag: "hand_mine", zone: "over", x: 18, z: 104.4, text: "Turn the pick hand", sub: "The cut is under Harrenvale. Point it back at the Green Gate, south-east." },
      { k: "flag", flag: "hand_kennel", zone: "over", x: 27, z: 107.5, text: "Turn the paw hand", sub: "The kennels are past Harrenvale's north woods. Point it north-east, over the river." },
      { k: "flag", flag: "bram_belt", zone: "over", x: 28, z: 137.2, text: "Find the belt around the great oak", sub: "North of the shrine path. The bark has moved." },
      { k: "flag", flag: "bram", zone: "over", x: 40, z: 114, text: "Speak Bram's name at the old stones", sub: "The forest shrine. He will not come quietly." },
      { k: "talk", npc: "voss", text: "Take what the belt held to Voss", sub: "His hall at the top of Harrenvale", lines: ["You lay the papers from the belt on the Castellan's table. He reads them standing, twice."] },
    ],
    rewards: { xp: 350, crowns: 90, items: [["cons_draught", 2]] },
  },
  {
    id: "q_oath", shared: true, name: "The Castellan's Oath", main: false, giver: "voss", requires: ["q_gate"], level: 4,
    offer: ["Harrenvale keeps its own oath. The road keeps none. Bandits camp in the old quarry road south-east.", "Five of them, and the road is ours again."],
    thanks: ["The road is quiet. The oath notices.", "Elspeth has been asking for anyone with an edge. Her house is by the west wall."],
    steps: [
      { k: "kill", kind: "bandit", n: 5, text: "Clear the Kingsroad bandits", sub: "Their camp is south-east of Harrenvale" },
      { k: "talk", npc: "voss", text: "Report to Castellan Voss", sub: "His hall at the top of town" },
    ],
    rewards: { xp: 300, crowns: 120, items: [] },
  },
  {
    id: "q_wolves", shared: true, name: "Wolves at Dusk", main: false, giver: "sera", requires: ["q_bell"], level: 1,
    offer: ["Wolves circle before they jump. Five of them and the children can play past the stakes again."],
    thanks: ["Five. I counted. Here, hides for your trouble."],
    steps: [
      { k: "kill", kind: "wolf", n: 5, text: "Thin the wolves", sub: "The forest north of Hearthfen" },
      { k: "talk", npc: "sera", text: "Tell Sera", sub: "By the north stakes" },
    ],
    rewards: { xp: 120, crowns: 25, items: [["mat_leather", 2]] },
  },
  {
    id: "q_mara", name: "Copper for Mara", main: false, giver: "mara", requires: ["q_bell"], level: 2,
    offer: ["Don't bring me a story. Bring me four copper and I'll owe you."],
    thanks: ["Good green copper. Here. That's what owing looks like."],
    steps: [{ k: "give", item: "mat_copper", n: 4, npc: "mara", text: "Bring Mara four copper", sub: "Creek veins need a Stone Pick" }],
    rewards: { xp: 110, crowns: 30, items: [["cons_bandage", 2]] },
  },
  {
    id: "q_penn", name: "Smoke and Bees", main: false, giver: "penn", requires: [], level: 1,
    offer: ["The hives want new smoke-wicks. Four fibre, if you're passing."],
    thanks: ["The bees will thank you by not stinging you. Mostly."],
    steps: [{ k: "give", item: "mat_fibre", n: 4, npc: "penn", text: "Bring Old Penn four fibre", sub: "Nettle and flax by the paths" }],
    rewards: { xp: 60, crowns: 15, items: [] },
  },
  {
    id: "q_first_hearth", shared: true, name: "Where the Hearth Was Lit", main: false, giver: "v3", requires: ["q_bell"], level: 2,
    offer: ["They lit the first hearth on a stone, not in a house. Go see what they carved on it.", "Then follow the path east to the ruined shrine. Come tell me which has stood the years better."],
    thanks: ["A hearth needs someone to tend it. Stone can wait."],
    steps: [
      { k: "reach", zone: "over", x: -34, z: 62, r: 8, text: "Find the first hearth stone", sub: "West of the forest path, beyond the creek" },
      { k: "reach", zone: "over", x: 40, z: 115.6, r: 8, text: "Visit the ruined shrine", sub: "Take the east fork deeper in the forest" },
      { k: "talk", npc: "v3", text: "Speak to Old Mabry", sub: "Near the workshop lane in Hearthfen" },
    ],
    rewards: { xp: 65, crowns: 12, items: [["cons_bandage", 1]] },
  },
  {
    id: "q_stilt_camp", shared: true, name: "Smoke on Stilts", main: false, giver: "v2", requires: ["q_bell"], level: 3,
    offer: ["I used to cut kindling beyond the creek. Now the goblins up on their stilts throw stones at anyone on the path.", "Drive off two of them. The one in the red cap is another matter."],
    thanks: ["I'll leave the axe by the door tonight. Might be I can use it for wood tomorrow."],
    steps: [
      { k: "reach", zone: "over", x: -42, z: 96, r: 14, text: "Find the goblin stilt camp", sub: "Take the west fork of the forest path" },
      { k: "kill", kind: "goblin", n: 2, text: "Drive off two goblins", sub: "Among the huts on stilts" },
      { k: "talk", npc: "v2", text: "Report back to Edda", sub: "By the cottages in Hearthfen" },
    ],
    rewards: { xp: 90, crowns: 20, items: [["cons_bandage", 2]] },
  },
  {
    id: "q_bridge_timber", shared: true, name: "Timber over Stone", main: false, giver: "bramble", requires: ["q_bell"], level: 2,
    offer: ["Corrin wants to know if the patch across the Kingsbridge will take a loaded cart. I don't trust it with a boot.", "Go look at the timber and report back. No need to trouble the gate."],
    thanks: ["I'll tell Corrin to unload before he crosses. We can carry sacks. We can't carry a cart out of the river."],
    steps: [
      { k: "reach", zone: "over", x: 82, z: 0, r: 5, text: "Inspect the timber patch", sub: "Take the east road to the middle of the Broken Kingsbridge" },
      { k: "talk", npc: "bramble", text: "Tell Captain Bramble about the bridge", sub: "He patrols the Hearthfen palisade" },
    ],
    rewards: { xp: 55, crowns: 14, items: [] },
  },
  {
    id: "q_coal", name: "Coal for the Forge", main: false, giver: "holt", requires: ["q_gate"], level: 4,
    offer: ["Quarry's on the east hill. Four coal and I'll fold you a steel ingot. A copper pick will break it loose."],
    thanks: ["Black and dry. Here's your steel."],
    steps: [{ k: "give", item: "mat_coal", n: 4, npc: "holt", text: "Bring Holt four coal", sub: "The quarry on Harrenvale's east hill" }],
    rewards: { xp: 150, crowns: 50, items: [["mat_steel", 1]] },
  },
  {
    id: "q_patrol", shared: true, name: "The Missing Patrol", main: false, giver: "maree", requires: ["q_gate"], level: 6,
    offer: ["Six of the watch walked north-east a week ago and three came back. They say deserters took the old beacon.", "Go and see. Bring them back if you can. If you can't, bring back that you tried."],
    thanks: ["Then it's done. I'll write their names. Take these; you look like you need them."],
    steps: [
      { k: "reach", zone: "kingdom", x: 100, z: 92, r: 24, text: "Find the old beacon", sub: "North-east of Harrenvale" },
      { k: "kill", kind: "deserter", n: 3, text: "Deal with the deserters", sub: "At the beacon" },
      { k: "talk", npc: "maree", text: "Tell Sister Maree", sub: "The infirmary by the church" },
    ],
    rewards: { xp: 350, crowns: 90, items: [["cons_draught", 2]] },
  },
  {
    id: "q_hounds", shared: true, name: "Feral Hounds of Millcross", main: false, giver: "aldo", requires: ["q_gate"], level: 5,
    offer: ["Hounds from the royal kennels, gone wild. They take a sheep a night. Four of them, maybe more."],
    thanks: ["Quiet nights. Here, take bread. Take two."],
    steps: [
      { k: "kill", kind: "hound", n: 4, text: "Drive off the feral hounds", sub: "Around Millcross mill, south-west" },
      { k: "talk", npc: "aldo", text: "Tell Aldo", sub: "Millcross" },
    ],
    rewards: { xp: 200, crowns: 60, items: [["cons_bread", 3]] },
  },
  {
    id: "q_stew", name: "Stew for the Watch", main: false, giver: "odo", requires: ["q_gate"], level: 4,
    offer: ["The night watch eats like a cavalry. Three roasts and I'll pay you better than I pay them."],
    thanks: ["Still warm. You can cook. Don't tell the watch."],
    steps: [{ k: "give", item: "cons_roast", n: 3, npc: "odo", text: "Bring Odo three roasts", sub: "Raw meat on the Gilded Ox's hearth" }],
    rewards: { xp: 160, crowns: 70, items: [] },
  },
  {
    id: "q_hides", name: "Hide for Brannoc", main: false, giver: "brannoc", requires: ["q_gate"], level: 7,
    offer: ["Royal hounds had hides like boiled leather. Three of those and I'll make you gloves you won't take off."],
    thanks: ["These will do. These will more than do."],
    steps: [{ k: "give", item: "mat_hound_hide", n: 3, npc: "brannoc", text: "Bring Brannoc three hound hides", sub: "Blackwood wolves and the kennel hounds" }],
    rewards: { xp: 260, crowns: 90, items: [["arm_hound_hands", 1]] },
  },
  // ------------------------------------------------------------ Harrenvale commissions
  {
    id: "q_wenna_road", shared: true, name: "A Fair Toll", main: false, giver: "wenna", requires: ["q_gate"], level: 5,
    offer: ["A cart can pay the gate or the men with knives. It can't pay both. Dunn saw where the men lie up."],
    thanks: ["I'll send a cart at first light. If it gets through, you'll have cheaper bread. Not fresh bread. Cheaper."],
    steps: [
      { k: "talk", npc: "watch1", text: "Ask Dunn about the missing carts", sub: "The west gate of Harrenvale", lines: ["Two of them by the rise west of town. They let the empty carts through."] },
      { k: "kill", kind: "bandit", n: 2, text: "Drive off two road bandits", sub: "The rise west of Harrenvale" },
      { k: "talk", npc: "wenna", text: "Report back to Wenna", sub: "The Harrenvale market" },
    ],
    rewards: { xp: 140, crowns: 45, items: [["cons_bread", 2]] },
  },
  {
    id: "q_odo_board", name: "The Empty Board", main: false, giver: "odo", requires: ["q_gate"], level: 5,
    offer: ["The stew's for the watch. I've a whole board of people who won't see a bowl of it. Boars are rooting up the north fields. Bring me four cuts and I'll see what's left after the bones."],
    thanks: ["That'll fill the board. Here's a roast from the last batch. Eat it before somebody puts a price on it."],
    steps: [
      { k: "reach", zone: "kingdom", x: -60, z: 72, r: 24, text: "Go to the north-west grazing fields", sub: "Beyond the north gate, west of the hunters' road" },
      { k: "kill", kind: "boar", n: 2, text: "Hunt two boars", sub: "Boars in the north-west fields carry raw meat" },
      { k: "give", npc: "odo", item: "mat_meat", n: 4, text: "Bring Odo four raw meat", sub: "The Gilded Ox in Harrenvale" },
    ],
    rewards: { xp: 150, crowns: 55, items: [["cons_roast", 1]] },
  },
  {
    id: "q_holt_rivets", name: "Rivets Before Rain", main: false, giver: "holt", requires: ["q_gate"], level: 6,
    offer: ["Brannoc says the rain gets into the watch's shields. I say the rivets were too short. Ask him what he needs before I make the wrong thing twice."],
    thanks: ["Broad heads. He could have said that the first time. I'll hammer the lot before the weather turns."],
    steps: [
      { k: "talk", npc: "brannoc", text: "Ask Brannoc about the watch's shields", sub: "The armourer's yard in Harrenvale", lines: ["Broad heads, not long shanks. Three iron will do the lot. Don't let him tell you otherwise."] },
      { k: "reach", zone: "kingdom", x: 125, z: 52, r: 24, text: "Visit the east quarry", sub: "On the hill east of Harrenvale; iron seams need an iron pick" },
      { k: "give", npc: "holt", item: "mat_iron", n: 3, text: "Bring Holt three iron", sub: "The smithy in Harrenvale" },
    ],
    rewards: { xp: 180, crowns: 55, items: [["mat_steel", 1]] },
  },
  {
    id: "q_voss_lamps", shared: true, name: "Lamps on the Road", main: false, giver: "voss", requires: ["q_oath"], level: 6,
    offer: ["The road's ours on parchment. I would like it to be ours after dark. Take word to the gate watch and walk as far as the old camp. I want to know where to hang the lamps."],
    thanks: ["Two lamps at the turn, then. I'll pay for oil. The fortress can pay for its own dark."],
    steps: [
      { k: "talk", npc: "watch3", text: "Speak with Osk at the south gate", sub: "The south gate and the road below it", lines: ["At the turn, where it starts to climb. Put a lamp there and a carter can see who's asking him to stop."] },
      { k: "reach", zone: "kingdom", x: 96, z: -82, r: 24, text: "Walk the Kingsroad to the old bandit camp", sub: "The road south-east of Harrenvale" },
      { k: "talk", npc: "voss", text: "Report the route to Voss", sub: "His hall at the top of town" },
    ],
    rewards: { xp: 120, crowns: 45, items: [] },
  },
  {
    id: "q_witches", shared: true, name: "The Bell Witches", main: false, giver: "liss", requires: ["q_causeway"], level: 11,
    offer: ["Two witches have taken to ringing the drowned bells at dusk. Every time they do, someone in Drear doesn't wake.", "Make them stop. I'll make it worth the walk."],
    thanks: ["No bells last night. Drear slept. Here."],
    steps: [
      { k: "kill", kind: "witch", n: 2, text: "Silence two bell witches", sub: "Their huts stand in the witch pools" },
      { k: "talk", npc: "liss", text: "Tell Liss", sub: "Her boat at Drear" },
    ],
    rewards: { xp: 500, crowns: 160, items: [["cons_greater_draught", 1]] },
  },
  // ------------------------------------------------------------ the Bells of Ashenhollow
  {
    id: "q_ashen", name: "The Bells of Ashenhollow", main: false, giver: "bran", requires: ["q_causeway"], level: 10,
    offer: [
      "You're going down the causeway? Then listen. Ashenhollow's cart hasn't come in three weeks.",
      "Travellers hear our chapel bell after dark. The chapel went under with its tower. There is no bell left to ring.",
      "Drear won't speak of it. Go and look, and come back and tell me what you find. Somebody has to say it plain.",
    ],
    thanks: [
      "So she stayed. And we left her there. God forgive us, we left her there.",
      "Now you have to choose, and I can't choose it for you. Tell Voss, and the law comes down on all of us. Or let her ring it once, and let it rest.",
    ],
    steps: [
      { k: "reach", zone: "mire", x: 31, z: 2, r: 10, text: "Find the sunken chapel of Ashenhollow", sub: "East of the causeway, where the chapel went under" },
      {
        k: "talk", npc: "merren", text: "Speak to the chapel keeper", sub: "She keeps the candles at the sunken chapel",
        lines: [
          "Anselm rings it. My husband. He drowned three winters back, and still he walks up from the water when the rope is left down.",
          "The bell calls them. Every time it rings, the drowned walk. I keep the candles lit so he can find his way back to the chapel.",
          "Drear left me here. They took the cart road and never looked back. I don't blame them. I stayed because somebody had to.",
        ],
      },
      { k: "kill", kind: "drowned", n: 3, text: "Lay three of the drowned to rest", sub: "They walk when the bell rings" },
      {
        k: "talk", npc: "bran", text: "Tell Bran what you found", sub: "Back in Drear, on the village deck",
        lines: [
          "Then it's true. The bell rings itself, and the dead walk for it.",
          "Voss would post a watch and take the bell down. The folk here would answer for leaving her. Or — let her ring it once, properly, and let it rest. Your call. I'll stand by either.",
        ],
      },
    ],
    rewards: { xp: 400, crowns: 100, items: [["cons_draught", 1]] },
  },
  {
    id: "q_ashen_truth", name: "The Bell Tolls True", main: false, giver: "bran", requires: ["q_ashen"], excludes: ["q_ashen_mercy"], level: 10,
    offer: [
      "Then tell him. Voss keeps the road; let him keep this too.",
      "Walk the Kingsroad and tell the Castellan what Ashenhollow hid. He'll post a watch and take the bell down.",
    ],
    thanks: [
      "A bell that calls the dead is a bell that comes down. I'll post a watch on the causeway road.",
      "The folk of Drear will answer for leaving a woman alone with the drowned. That is the law, and the law is mine to carry.",
    ],
    steps: [
      { k: "reach", zone: "kingdom", x: -40, z: 0, r: 40, text: "Walk the Kingsroad to Harrenvale", sub: "East through the barricade, then the wheat" },
      {
        k: "talk", npc: "voss", text: "Tell Castellan Voss", sub: "His hall at the top of town",
        lines: [
          "A drowned bell that rings itself. I have heard worse, and I have heard it from better men.",
          "I'll post a watch on the causeway and take the bell down. The folk who left her will answer for it. That is the law.",
        ],
      },
    ],
    rewards: { xp: 300, crowns: 180, items: [["cons_draught", 2]] },
  },
  {
    id: "q_ashen_mercy", name: "Let the Bell Rest", main: false, giver: "merren", requires: ["q_ashen"], excludes: ["q_ashen_truth"], level: 10,
    offer: [
      "You heard him, then. Anselm. He only wants to be remembered properly.",
      "Three rotcap, for the candles. It grows on what drowned, and there is no shortage of that here. Then stand with me, and we will ring it once.",
    ],
    thanks: [
      "One ring. Properly. Then quiet.",
      "Thank you. Tell Drear I kept the candles lit, and tell them they can stop being ashamed now.",
    ],
    steps: [
      { k: "give", item: "herb_rotcap", n: 3, npc: "merren", text: "Bring Merren three rotcap for the chapel candles", sub: "It grows on what drowned" },
      {
        k: "talk", npc: "merren", text: "Ring the bell with Merren", sub: "The sunken chapel",
        lines: [
          "Three rotcap. The candles will burn all night. That is enough.",
          "Stand with me. One ring, for Anselm, and then the rope comes down. Let him rest, and let me go home.",
        ],
      },
    ],
    rewards: { xp: 500, crowns: 60, items: [["cons_rot_tonic", 2]] },
  },
  // ---------------------------------------------------------------- Chapter II: the Undead Wasteland
  {
    id: "q_wasteland", name: "The Grave King", main: true, giver: "caldus", requires: ["q_keep"], level: 14,
    offer: [
      "A living face. In the Wasteland. Sit, before you fall down. I am Brother Caldus. I bury what will stay buried.",
      "Past the dead river stands the Citadel, and in it a king who will not lie down. Every dead thing here kneels to him.",
      "Thin the dead on the road. Silence the necromancers in their towers. Then the Confessor at the bone gate, and the king himself.",
    ],
    thanks: ["The court is quiet. Listen. No marching. For the first time in a hundred years, no marching.", "Take the shard. It points somewhere. Most broken things do."],
    steps: [
      { k: "reach", zone: "waste", text: "Go down into the Wasteland", sub: "Through the broken ring of the Black Keep" },
      { k: "talk", npc: "caldus", text: "Find the living priest", sub: "A camp of last rites, west of the road", lines: ["So the Keep let you through. Good. Then it can let others through too. We must be quick."] },
      { k: "kill", kind: "skeleton", n: 6, text: "Lay the road's dead to rest", sub: "Skeletons along the ash road" },
      { k: "kill", kind: "necromancer", n: 2, text: "Silence the towers", sub: "Necromancers east and west of the dead river" },
      { k: "flag", flag: "citadel_gate", text: "Open the bone gate", sub: "The Grave Confessor chants before the Citadel" },
      { k: "reach", zone: "citadel", text: "Enter the Dead Citadel", sub: "North, at the end of the ash road" },
      { k: "boss", boss: "grave_king", text: "Defeat the Grave King", sub: "The Throne of Femurs. His court will rise to fight for him." },
    ],
    rewards: { xp: 3000, crowns: 800, items: [["cons_last_rites", 3]] },
  },
  {
    id: "q_last_rites", name: "Last Rites", main: false, giver: "caldus", requires: ["q_keep"], level: 15,
    offer: ["The candles are almost out. Tallow from the shambling dead, grave dust from the bones. Bring me enough and I will name them all."],
    thanks: ["Every candle is a name. You have given me forty names tonight. Here, for the road."],
    steps: [
      { k: "kill", kind: "zombie", n: 5, text: "Put down the shambling dead", sub: "Zombies in the dead village west of the road" },
      { k: "give", npc: "caldus", item: "mat_tallow", n: 3, text: "Bring Caldus tallow", sub: "Zombies carry it", lines: ["Good. Good. This will burn for a week."] },
      { k: "give", npc: "caldus", item: "mat_grave_dust", n: 4, text: "Bring Caldus grave dust", sub: "Skeletons and ghosts leave it behind", lines: ["Dust to the censer. They will sleep now."] },
    ],
    rewards: { xp: 1200, crowns: 300, items: [["cons_last_rites", 2], ["mat_grave_iron", 2]] },
  },
  {
    id: "q_last_drummer", name: "The Last Drummer", main: false, shared: true, chapter: 2, giver: "caldus", requires: ["q_keep"], level: 15,
    offer: ["At the edge of the village there's a stone for Tam Greel. His company was told to march as long as they could hear his drum.", "Go to his stone. If the dead are still listening, give them a little quiet."],
    thanks: ["Eleven years old. They could have told him when to stop. I'll go and tell him now."],
    steps: [
      { k: "reach", zone: "waste", x: -72, z: -6, r: 8, text: "Find Tam Greel's grave", sub: "North of the ruined village, west of the ash road" },
      { k: "kill", kind: "ghost", n: 2, text: "Quiet two restless ghosts", sub: "Look for the pale shapes along the dead river" },
      { k: "talk", npc: "caldus", text: "Tell Caldus about the drummer", sub: "Last rites camp", lines: ["The stone says he kept time to the end. Nobody thought to tell him that was enough."] },
    ],
    rewards: { xp: 480, crowns: 90, items: [["cons_last_rites", 1]] },
  },
  {
    id: "q_rib_causeway", name: "A Way Back", main: false, shared: true, chapter: 2, giver: "caldus", requires: ["q_keep"], level: 16,
    offer: ["I used to carry the wounded home across that river. Now the river's gone and the bridge is bones.", "Walk it for me. If there's still a way back from the bone gate, I want to know before I send anyone up that road."],
    thanks: ["A bridge, then. Not a threshold. Remember that when you come back this way."],
    steps: [
      { k: "reach", zone: "waste", x: 3, z: 21, r: 8, text: "Find the rib causeway", sub: "Follow the ash road north to the dead river" },
      { k: "reach", zone: "waste", x: 0, z: 110, r: 8, text: "Scout the road below the bone gate", sub: "Stay on the ash road, short of the Confessor" },
      { k: "talk", npc: "caldus", text: "Report the way back", sub: "Last rites camp", lines: ["Good. A retreat is a road too. Too many of us forgot that."] },
    ],
    rewards: { xp: 420, crowns: 80, items: [["cons_greater_draught", 1]] },
  },
  {
    id: "q_bone_gate_watch", name: "The Unrelieved Watch", main: false, shared: true, chapter: 2, giver: "caldus", requires: ["q_keep"], level: 17,
    offer: ["Two knights still watch the bone gate. They face the Citadel, as if they mean to keep something in.", "Nobody came to relieve them. Put them down, then look from their side of the gate. Tell me which way the other dead are facing."],
    thanks: ["Facing out. So the two at the gate were the only ones looking the right way. I'll remember that."],
    steps: [
      { k: "reach", zone: "waste", x: 0, z: 113, r: 9, text: "Approach the knights' watch", sub: "North on the ash road, beneath the bone gate" },
      { k: "kill", kind: "undead_knight", n: 2, text: "Relieve two undead knights", sub: "The sentries below the bone gate" },
      { k: "reach", zone: "citadel", x: 0, z: 10, r: 7, text: "Look into the Citadel's entry hall", sub: "Pass the bone gate after the Grave Confessor falls" },
      { k: "talk", npc: "caldus", text: "Tell Caldus what the knights were guarding", sub: "Last rites camp", lines: ["The ranks inside were ready to march out? Then those two were still holding a line."] },
    ],
    rewards: { xp: 650, crowns: 120, items: [["mat_grave_iron", 1]] },
  },
  // ---------------------------------------------------------------- the deep below the Lanternvein Mine
  {
    id: "q_deep_sump", name: "The Drowned Forge", main: false, giver: "caldus", requires: ["q_wasteland"], level: 22,
    offer: [
      "The shard you brought me out of the Citadel. It points down. Not north, not to the sea. Down.",
      "The miners at the Lanternvein say the bottom gallery floods and drains like breathing. Something lives in the water. Go and see what the shard wants.",
    ],
    thanks: ["A mother of silt. And she was guarding pearls. The dead buried their treasure deep; something deeper ate it.", "Keep going down. The shard is warmer now."],
    steps: [
      { k: "reach", zone: "sump", text: "Go down into the Drowned Forge", sub: "Down the drowned stair at the bottom of the Lanternvein Mine" },
      { k: "kill", kind: "oozeling", n: 4, text: "Clear the slime from the galleries", sub: "Oozelings rise from the flooded pockets" },
      { k: "boss", boss: "sump_mother", text: "Defeat the Sump Mother", sub: "The great pool at the end of the forge" },
    ],
    rewards: { xp: 5000, crowns: 900, items: [["mat_moonsilver", 4], ["cons_greater_draught", 2]] },
  },
  {
    id: "q_deep_wyrm", name: "The Wyrmgate Halls", main: false, giver: "caldus", requires: ["q_deep_sump"], level: 32,
    offer: [
      "Past the Forge the rock runs hot. The miners who went further came back with their beards singed and would not say what they saw.",
      "Something breathes fire down there. Take water, take a shield, and take your time on the vents.",
    ],
    thanks: ["A wyrm. Under our feet, all those years. I will say a rite for the miners it took.", "One more door. The shard has started to hum."],
    steps: [
      { k: "reach", zone: "wyrm", text: "Enter the Wyrmgate Halls", sub: "Past the Sump Mother's pool" },
      { k: "kill", kind: "warg", n: 4, text: "Break the warg packs", sub: "They hunt the hot tunnels" },
      { k: "boss", boss: "ash_wyrm", text: "Slay the Ash Wyrm", sub: "The fire cavern at the end of the halls" },
    ],
    rewards: { xp: 10000, crowns: 1800, items: [["mat_ashsteel", 4], ["cons_greater_draught", 3]] },
  },
  {
    id: "q_deep_heart", name: "The Heart of Veyr", main: false, giver: "caldus", requires: ["q_deep_wyrm"], level: 45,
    offer: [
      "The shard is singing now. I can hear it from across the camp. Whatever it was cut from is below the wyrm's hollow.",
      "The old books call it the heart of the march. They also say it has more than one head. Go carefully. Go together, if you can.",
    ],
    thanks: ["The shard has gone quiet. So has the ground. I did not know it was humming until it stopped.", "Whatever you carry out of there, you earned. The march owes you a debt it cannot count."],
    steps: [
      { k: "reach", zone: "heart", text: "Descend to the Heart of Veyr", sub: "Below the Ash Wyrm's cavern" },
      { k: "kill", kind: "deep_brood", n: 2, text: "Kill the deep brood", sub: "The great spiders that nest in the crystal galleries" },
      { k: "boss", boss: "hydra", text: "Defeat the Veyr Hydra", sub: "The crystal chamber at the very bottom" },
    ],
    rewards: { xp: 20000, crowns: 3500, items: [["mat_veyrite", 4], ["cons_greater_draught", 4]] },
  },
];

export const QUEST_BY_ID: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]));
