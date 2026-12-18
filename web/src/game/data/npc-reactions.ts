/**
 * NPC-03: what Hearthfen's people say about the bosses you have put down, and what anyone says about a boss's
 * weapon in your hand (Docs/design/QUEST_NARRATIVE_AND_PROGRESSION_MAP.md §4, "Reactivity rules").
 *
 * Harrenvale, the Mire and the Wasteland carry one `after` line each in their NPC defs. BOSS_NEWS is for the
 * village they all set out from; ROAD_NEWS (NPC-04) gives the named people along the road a line for each later
 * boss their own `after` line does not cover.
 */

/** Boss flags in the order the campaign reaches them; a villager talks about the latest one that is set. */
export const BOSS_ORDER = ["cookie", "bram", "boe", "finlay", "grave_king", "sump_mother", "ash_wyrm", "hydra"] as const;
export type BossFlag = (typeof BOSS_ORDER)[number];

/** Per Hearthfen villager: one thing they have to say once each boss is down. `villager` covers Harl, Edda and Mabry. */
export const BOSS_NEWS: Record<string, Partial<Record<BossFlag, string>>> = {
  mara: {
    cookie: "Toy steel. Bright as a spoon and half as hard. Still, you brought it home.",
    bram: "Heartwood off the Warden. I've waited thirty years to put an edge on a haft like that.",
    boe: "They say the hound's collar was red iron. Bring me a link of it if you ever find one.",
    finlay: "Black Knight steel. I'd melt it down if I thought it would stay melted.",
    grave_king: "A king's marrow in my fire. I'll be telling that one when I can't lift a hammer.",
    sump_mother: "Moonsilver out of the deep. It sings when I quench it. I've never heard metal sing.",
    ash_wyrm: "Ashsteel. It won't cool. I left a bar on the anvil overnight and it was still warm at dawn.",
    hydra: "Veyrite. I don't know what to make from it. I think it knows what it wants to be.",
  },
  penn: {
    cookie: "The hives went quiet the night the castle stopped. First proper sleep they've had all year.",
    bram: "The trees on the north side don't lean so much. The bees noticed before I did.",
    boe: "The dogs up north have stopped howling, they say. Good. Neither have my bees.",
    finlay: "A knight, they say. In my day the knights came to us for honey, not the other way round.",
    grave_king: "The bell's sweeter since the Wasteland went still. Don't ask me how I know. I just do.",
    sump_mother: "The well water tastes of stone again, not of something underneath. The bees drink from it now.",
    ash_wyrm: "Warm ground, they're saying, under the mine. My hives have been sleepy all week. Content, I think.",
    hydra: "The ground stopped humming. I never knew it hummed. The bees knew. They're dancing like spring.",
  },
  bramble: {
    cookie: "The castle's dark at night now. I keep looking at it anyway. Habit.",
    bram: "The tree line's quieter since the Warden fell. I still don't turn my back on it.",
    boe: "A hound the size of a cart, and you walked in after it. Remind me never to annoy you.",
    finlay: "The Black Knight. I stood watch on this palisade for twenty years and never once thought I'd hear that name finished.",
    grave_king: "There's talk of a king in the Wasteland, and of you. I'll believe it when you tell me. Go on, then.",
    sump_mother: "Under the mine, they say. Something in the water. I'll keep my feet on the palisade, ta.",
    ash_wyrm: "A dragon. A real one. And you walked out of its hole. I'm adding a verse to the watch song.",
    hydra: "Many heads, the miners said, and you took every one. I'll stand my watch easier now.",
  },
  sera: {
    cookie: "You learned the tell. I saw it in how you walked back through the gate.",
    bram: "The deer are back on the north side. The Warden kept them out. Or kept them in.",
    boe: "A hound that size leaves tracks you could sleep in. Glad I never had to follow them.",
    finlay: "You fought a knight in a fortress and came home. The wolves won't trouble you again.",
    grave_king: "Bones walking, and a king to walk them. I'll stick to wolves, thank you.",
    sump_mother: "Spiders in the deep, and a mother of mud. I'd rather the wolves. At least you can see a wolf coming.",
    ash_wyrm: "Wargs down there, they say. Bigger than wolves and twice as clever. You'd make a fine hunter, you know.",
    hydra: "The deep's gone quiet. Even the bats have come up to the woods. I've never seen so many.",
  },
  corrin: {
    cookie: "Toys are selling. Nobody wants them. Everybody wants to say they own one.",
    bram: "Heartwood fetches a price you wouldn't believe. Not that I'm asking. I'm asking.",
    boe: "Carts are talking about the Kennels. Carts talk, I listen, prices move.",
    finlay: "The Kingsroad's open both ways now. Good for trade. Bad for my excuses.",
    grave_king: "Grave iron, coming through from the Wasteland. Dear, and worth it.",
    sump_mother: "Pearls from under the mine! Grey ones. Nobody knows what to charge. I charge a great deal.",
    ash_wyrm: "Wyrm scale. One scale. A buyer from the Kingsroad offered me a cart for it. I said two carts.",
    hydra: "Veyrite at the market. The merchants won't touch it with bare hands. I wear gloves and smile.",
  },
  villager: {
    cookie: "The children sleep through now. You did that. Thank you.",
    bram: "They say the forest has a new quiet in it. My husband went to look. He came back with mushrooms.",
    boe: "My cousin in Harrenvale says the hound's dead and it was someone from here. Was it you?",
    finlay: "The Black Knight. My grandmother used to frighten us with him. Now what do I frighten mine with?",
    grave_king: "There's a candle for you in every window on the lane. Don't let it go to your head.",
    sump_mother: "My brother works the Lanternvein. He says the bottom gallery doesn't flood any more. Was that you too?",
    ash_wyrm: "A dragon under our feet all this time. I'm not sleeping in the cellar again, whatever my husband says.",
    hydra: "The children asked if you have more heads than the beast. I said probably. Please don't prove me wrong.",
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
    sump_mother: "New page in the log: the Sump. Struck out the same day it was opened. A first.",
    ash_wyrm: "The garrison had a wager on the wyrm. I won't say who backed you. It was me.",
    hydra: "Last page of the log. I wrote your name at the bottom and drew a line under it. That's all I'll say.",
  },
  elspeth: {
    finlay: "They say the Black Knight's banners are down. Boe never liked flags. He'd bark at them till they stopped moving.",
    grave_king: "The dead are lying still, they say. I hope he is too. Somewhere warm, with the bell where he can hear it.",
    sump_mother: "There's a new well-song in the village, about a mother of mud. I don't like it. Boe would have barked at it.",
    ash_wyrm: "Fire under the hills. My mother said so, and no one believed her. Tell her she was right, if you pass her stone.",
    hydra: "The quiet you brought up from the deep. I can feel it in the floorboards. Thank you.",
  },
  holt: {
    boe: "Somebody brought in a link of red collar to mend. I wouldn't touch it. Not yet.",
    grave_king: "No grave dust in the bellows any more. The forge burns cleaner. Maren would have laughed at that.",
    sump_mother: "Moonsilver in my bellows. Burns blue. I had to stand back a pace.",
    ash_wyrm: "Ashsteel wants a hotter fire than mine. I've been building. Bring me a scale and I'll build faster.",
    hydra: "Veyrite. I put a chip of it on the anvil and it rang on its own. I'm keeping that chip.",
  },
  phem: {
    grave_king: "The bells can rest. I can't. Forty years of ringing doesn't stop because the dead do.",
    sump_mother: "The bell rope's been damp all month. Something below dried out last night. So did the rope.",
    ash_wyrm: "The bell rang on its own when the wyrm died. Just once. I didn't touch it. I swear I didn't.",
    hydra: "The bells are tuned now. All of them. I didn't do it. I think the ground did.",
  },
  liss: {
    grave_king: "Salt on the wind from the south-west. First time in years. Good for trade, bad for eels.",
    sump_mother: "The eels are back in the drain. Fat ones. Whatever was eating them under the mine has stopped.",
    ash_wyrm: "Warm water in the ditches this week. The eels love it. I love the eels. Thank you, I suppose.",
    hydra: "The drain runs clear down to the stones. Forty years and I never saw the bottom.",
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
  wpn_ursine_maul: ["That maul's got claw marks on the head. From the inside.", "Is that the Hollow Bear's? It smells of the old woods."],
  wpn_broodfang: ["That blade is a fang. A spider's fang. Please put it somewhere I can't see it.", "Something laid eggs in that steel once. I can tell."],
  wpn_tuskbreaker: ["A hammer with a tusk for a head. The Wasteland grows them big.", "That's ivory and grave iron. You'd break a wall with it."],
  wpn_tidecaller: ["Your spear's dripping. It's not raining.", "That came up from under the mine? It smells of deep water."],
  wpn_wyrmfang: ["That sword's warm. I can feel it from here.", "A wyrm's tooth on a hilt. Don't point it at the thatch."],
  wpn_manythroat: ["That axe has teeth in the haft. Three kinds.", "The Hydra's? Then which head did it come from? All of them?"],
  wpn_soulbreaker_pick: ["That pick hums. Picks shouldn't hum.", "What does that break, exactly? No. Don't tell me."],
};
