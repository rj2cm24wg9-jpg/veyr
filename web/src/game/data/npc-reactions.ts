/**
 * NPC-03: what Hearthfen's people say about the bosses you have put down, and what anyone says about a boss's
 * weapon in your hand (Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md §4, "Reactivity rules").
 *
 * Harrenvale, the Mire and the Wasteland carry one `after` line each in their NPC defs. BOSS_NEWS is for the
 * village they all set out from; ROAD_NEWS (NPC-04) gives the named people along the road a line for each later
 * boss their own `after` line does not cover.
 */

/** Boss flags in the order the campaign reaches them; a villager talks about the latest one that is set. */
export const BOSS_ORDER = ["cookie", "bram", "boe", "finlay", "grave_king"] as const;
export type BossFlag = (typeof BOSS_ORDER)[number];

/** Per Hearthfen villager: one thing they have to say once each boss is down. `villager` covers Harl, Edda and Mabry. */
export const BOSS_NEWS: Record<string, Partial<Record<BossFlag, string>>> = {
  mara: {
    cookie: "Toy steel. Bright as a spoon and half as hard. Still, you brought it home.",
    bram: "Heartwood off the Warden. I've waited thirty years to put an edge on a haft like that.",
    boe: "They say the hound's collar was red iron. Bring me a link of it if you ever find one.",
    finlay: "Black Knight steel. I'd melt it down if I thought it would stay melted.",
    grave_king: "A king's marrow in my fire. I'll be telling that one when I can't lift a hammer.",
  },
  penn: {
    cookie: "The hives went quiet the night the castle stopped. First proper sleep they've had all year.",
    bram: "The trees on the north side don't lean so much. The bees noticed before I did.",
    boe: "The dogs up north have stopped howling, they say. Good. Neither have my bees.",
    finlay: "A knight, they say. In my day the knights came to us for honey, not the other way round.",
    grave_king: "The bell's sweeter since the Wasteland went still. Don't ask me how I know. I just do.",
  },
  bramble: {
    cookie: "The castle's dark at night now. I keep looking at it anyway. Habit.",
    bram: "The tree line's quieter since the Warden fell. I still don't turn my back on it.",
    boe: "A hound the size of a cart, and you walked in after it. Remind me never to annoy you.",
    finlay: "The Black Knight. I stood watch on this palisade for twenty years and never once thought I'd hear that name finished.",
    grave_king: "There's talk of a king in the Wasteland, and of you. I'll believe it when you tell me. Go on, then.",
  },
  sera: {
    cookie: "You learned the tell. I saw it in how you walked back through the gate.",
    bram: "The deer are back on the north side. The Warden kept them out. Or kept them in.",
    boe: "A hound that size leaves tracks you could sleep in. Glad I never had to follow them.",
    finlay: "You fought a knight in a fortress and came home. The wolves won't trouble you again.",
    grave_king: "Bones walking, and a king to walk them. I'll stick to wolves, thank you.",
  },
  corrin: {
    cookie: "Toys are selling. Nobody wants them. Everybody wants to say they own one.",
    bram: "Heartwood fetches a price you wouldn't believe. Not that I'm asking. I'm asking.",
    boe: "Carts are talking about the Kennels. Carts talk, I listen, prices move.",
    finlay: "The Kingsroad's open both ways now. Good for trade. Bad for my excuses.",
    grave_king: "Grave iron, coming through from the Wasteland. Dear, and worth it.",
  },
  villager: {
    cookie: "The children sleep through now. You did that. Thank you.",
    bram: "They say the forest has a new quiet in it. My husband went to look. He came back with mushrooms.",
    boe: "My cousin in Harrenvale says the hound's dead and it was someone from here. Was it you?",
    finlay: "The Black Knight. My grandmother used to frighten us with him. Now what do I frighten mine with?",
    grave_king: "There's a candle for you in every window on the lane. Don't let it go to your head.",
  },
};

/** The latest boss this villager has something to say about, or null. */
/**
 * NPC-04: the named people along the road (§4 "NPC arcs"). Each already says one thing after one boss (`after` in
 * kingdom_npcs.ts / mire_npcs.ts); these are the bosses that come after. Caldus and Tanic are left to the quest
 * line that owns them.
 */
export const ROAD_NEWS: Record<string, Partial<Record<BossFlag, string>>> = {
  voss: {
    boe: "The north gate log says no dogs last night. First blank line in that column since I took the post.",
    grave_king: "I've closed the Wasteland page. Not struck out. Closed. There's a difference, and I'll thank you to know it.",
  },
  elspeth: {
    finlay: "They say the Black Knight's banners are down. Boe never liked flags. He'd bark at them till they stopped moving.",
    grave_king: "The dead are lying still, they say. I hope he is too. Somewhere warm, with the bell where he can hear it.",
  },
  holt: {
    boe: "Somebody brought in a link of red collar to mend. I wouldn't touch it. Not yet.",
    grave_king: "No grave dust in the bellows any more. The forge burns cleaner. Maren would have laughed at that.",
  },
  phem: {
    grave_king: "The bells can rest. I can't. Forty years of ringing doesn't stop because the dead do.",
  },
  liss: {
    grave_king: "Salt on the wind from the south-west. First time in years. Good for trade, bad for eels.",
  },
};

/** The line for the latest boss down, if this speaker has one for that boss; older news is not brought up. */
export function latestBossNews(id: string, done: (flag: BossFlag) => boolean): { flag: BossFlag; line: string } | null {
  const table = BOSS_NEWS[id] ?? ROAD_NEWS[id] ?? (/^v\d+$/.test(id) ? BOSS_NEWS.villager : undefined);
  if (!table) return null;
  for (let i = BOSS_ORDER.length - 1; i >= 0; i--) {
    const flag = BOSS_ORDER[i];
    if (done(flag)) return table[flag] ? { flag, line: table[flag]! } : null;
  }
  return null;
}

/** What people say when you walk up to them holding a boss's weapon. Any villager says it, once per weapon. */
export const TROPHY_REMARKS: Record<string, readonly string[]> = {
  wpn_cookie_blade: ["Is that Cookie's? Put it away, the children will see.", "That's a toy's sword. Don't wave it about near the nursery."],
  wpn_cookie_pick: ["That pick came out of the castle. I'd know that paint anywhere.", "Cookie's pick? Keep it low. The children still dream about him."],
  wpn_smacko: ["Is that the thing they called Smacko? It looks like it bites.", "That club's been in a hound's mouth. You can smell it from here."],
  wpn_bram_maul: ["That maul has bark on it. Still growing, by the look.", "Is that the Warden's? It looks like it would rather be a tree."],
  wpn_heartwood_axe: ["Warden's heartwood on a haft. Someone in this village did fine work.", "That hatchet's grain runs like a living thing."],
  wpn_finlay_longsword: ["That's the Black Knight's blade. I'd know the guard from the old songs.", "Finlay's sword, in your hand. The old songs never said how that would look."],
  wpn_grave_blade: ["That blade's colder than the room. Is that a king's?", "Put that away. It makes the candles lean."],
  wpn_crownbreaker_axe: ["An axe that remembers a crown. Don't swing it near my roof.", "Grave iron and something worse. Where did you get that?"],
  wpn_soulbreaker_pick: ["That pick hums. Picks shouldn't hum.", "What does that break, exactly? No. Don't tell me."],
  wpn_stevie_flipper: ["Is that a spatula? It smells of onions and victory.", "Stevie's flipper. Don't let it near my bread, it'll want to toast it."],
  wpn_grease_sword: ["That blade's shiny with grease. Gus never cleaned anything in his life.", "Is that from Burger Land? It smells like the fryer."],
  wpn_charsteel_sword: ["Char-steel. Pete forged that in his own smoke pit, they say.", "That sword's been in a fire and liked it."],
};
