// NPC-03: the conversations with replies. Each graph is one person: who they are shows in what they ask
// and what they will tell you, and it changes with what you have done. Graph shape: systems/dialogue/dialogue.ts.
//
// People without a graph keep their old lines (npcs.ts). Quests still come first: an offer or a quest step
// with this person is spoken before any graph.

import type { Graph } from "../systems/dialogue/dialogue.ts";
import { withFolk } from "../systems/dialogue/folk.ts";
import { FOLK } from "./folk/index.ts";

const WOLVES = ["warg", "gravewolf"];
const WEBS = ["spider", "spiderling", "broodmother"];
const DEAD = ["skel_archer", "wraith", "gravewolf"];

/** Sera, Hearthfen's hunter: practical, dry, worried about what moves after dark. Gives a night hunt. */
const sera: Graph = {
  npc: "sera",
  start: [
    { if: { said: "sera_warg_paid" }, to: "after" },
    { if: { all: [{ said: "sera_warg" }, { killed: [["warg"], 1] }] }, to: "warg_done" },
    { if: { said: "sera_warg" }, to: "warg_wait" },
    { if: { night: true }, to: "night" },
    { to: "hello" },
  ],
  nodes: {
    hello: {
      hub: true,
      lines: ["Mind the snares by the stream. Mine, not the goblins'. Theirs are worse."],
      choices: [
        { text: "What hunts out here?", to: "what" },
        { text: "Anything I should know about the night?", to: "night_ask" },
        { text: "Just passing.", to: null },
      ],
    },
    night: {
      hub: true,
      lines: ["You're out late. So am I, and I don't like it either."],
      choices: [
        { text: "What's moving tonight?", to: "night_ask" },
        { text: "I'll keep my eyes open.", to: null },
      ],
    },
    what: {
      lines: ["By day? Wolves, deer, the odd boar. Nothing that wants you more than you want it."],
      pick: [
        "Rabbits by the field edges. Walk, don't run, or you'll never get near one.",
        "Deer drink at dawn. You'll hear them before you see them.",
        "Goblins in the trees to the west. They don't hunt. They steal.",
      ],
      choices: [
        { text: "And after dark?", to: "night_ask" },
        { text: "Thanks.", to: null },
      ],
    },
    night_ask: {
      lines: [
        "After dark it's different. There's a warg up past the glade, a big grey one. When it howls the wolves come running, and they don't stop.",
        "And in the deep wood, webs. Things that sit still until you're close enough to touch.",
      ],
      choices: [
        { text: "I'll hunt the warg for you.", to: "warg_take", if: { notSaid: "sera_warg", flag: "night_foes" } },
        { text: "How do I fight them?", to: "advice" },
        { text: "I'll stay by the fire.", to: "coward" },
      ],
    },
    advice: {
      lines: [
        "Kill the warg first. Without it the pack is just wolves again.",
        "Spiders spit a web where you're standing. Move when you see it, then hit back while it's still sitting there.",
      ],
      choices: [
        { text: "I'll hunt the warg for you.", to: "warg_take", if: { notSaid: "sera_warg", flag: "night_foes" } },
        { text: "Good advice.", to: null },
      ],
    },
    coward: { lines: ["Wise. Most of the people I bury weren't."] },
    warg_take: {
      lines: ["Then go after dusk. Past the glade, north-east. Bring me word it's dead and I'll make it worth your while."],
      effect: { remember: ["sera_warg"], note: "Sera's hunt: kill the warg past the glade, at night" },
    },
    warg_wait: {
      hub: true,
      lines: ["The warg's still out there. I heard it last night. Past the glade, after dusk."],
      choices: [
        { text: "Remind me how to fight it.", to: "advice" },
        { text: "I'm going.", to: null },
      ],
    },
    warg_done: {
      lines: ["You did it? I didn't hear it last night. Strange, how quiet it was.", "Here. Something for the cold, and coin for the trouble."],
      effect: { remember: ["sera_warg_paid"], give: [["coin_crown", 40], ["cons_nightwatch", 1]], note: "Sera's hunt: done" },
    },
    after: {
      hub: true,
      lines: ["The glade's been quieter since the warg."],
      pick: [
        "If you bring me a warg fang, keep it. Hang it by your door. It means something out here.",
        "The wolves still come, but they come slower.",
        "I owe you a drink. Odo's, in Harrenvale, if you ever get that far.",
      ],
      choices: [{ text: "Any news?", to: "what" }, { text: "Take care, Sera.", to: null }],
    },
  },
};

/** Mara, Hearthfen's smith: blunt, proud of her work, curious about what the night leaves behind. */
const mara: Graph = {
  npc: "mara",
  start: [
    { if: { any: [{ has: ["mat_bear_claw", 1] }, { has: ["mat_warg_fang", 1] }] }, to: "trophy" },
    { if: { killed: [[...WOLVES, ...WEBS, "bear", "bat", "ooze", "skel_archer", "wraith"], 1] }, to: "seen" },
    { to: "hello" },
  ],
  nodes: {
    hello: {
      hub: true,
      lines: [],
      pick: [
        "If it's not iron or flint, it's not my business.",
        "The forge is hot. Don't lean on it.",
        "Bring me copper and I'll make you something that doesn't bend.",
      ],
      choices: [
        { text: "What can you make?", to: "make" },
        { text: "Do you ever work after dark?", to: "night" },
        { text: "Goodbye.", to: null },
      ],
    },
    make: {
      lines: ["Knives, picks, swords if you've the metal. The bench by the lane makes the rest.", "Hides from the night's things cure into good leather, if you take them to an armourer."],
      choices: [{ text: "Good to know.", to: null }],
    },
    night: {
      lines: ["Never. Something taps on the shutters when the fire's low. I don't open them."],
      choices: [{ text: "What taps?", to: "taps" }, { text: "Fair enough.", to: null }],
    },
    taps: { lines: ["Bats, I tell myself. Bats."] },
    seen: {
      hub: true,
      lines: ["You've been out at night. I can smell it on you: wet fur and something worse."],
      choices: [
        { text: "What do I do with what they drop?", to: "make" },
        { text: "It's been a long night.", to: null },
      ],
    },
    trophy: {
      hub: true,
      lines: ["Is that a claw? Let me see. Fine work, whoever grew it.", "Keep it. A smith can't make that, and a smith knows."],
      choices: [{ text: "Can you use it?", to: "make" }, { text: "I'll keep it.", to: null }],
    },
  },
};

/** Captain Bramble, Hearthfen's guard: dutiful, a little pompous, honest about what he cannot protect. */
const bramble: Graph = {
  npc: "bramble",
  start: [{ if: { night: true }, to: "night" }, { to: "hello" }],
  nodes: {
    hello: {
      hub: true,
      lines: ["Captain Bramble. Of the watch. Such as it is."],
      choices: [
        { text: "Any trouble?", to: "trouble" },
        { text: "What should I watch for at night?", to: "warn" },
        { text: "Carry on, Captain.", to: null },
      ],
    },
    night: {
      hub: true,
      lines: ["Inside the lamps, if you've any sense. I can't watch the whole wood."],
      choices: [{ text: "What's out there?", to: "warn" }, { text: "I can look after myself.", to: "brave" }],
    },
    trouble: {
      lines: ["Goblins steal, wolves eat, and the children climb things. Same as ever."],
      pick: ["The bridge on the Kingsroad. Something dead was seen standing on it. I didn't go to look.", "The old shrine in the forest. People go there to rest. Some don't come back the same."],
      choices: [{ text: "And after dark?", to: "warn" }, { text: "I'll keep it in mind.", to: null }],
    },
    warn: {
      lines: [
        "Archers. Dead ones, near the old shrine. They shoot where you're standing, so don't stand still.",
        "And there's talk of a pale thing in the east wood. It isn't there, and then it's behind you.",
      ],
      choices: [{ text: "How do I fight it?", to: "wraith" }, { text: "Thank you, Captain.", to: null }],
    },
    wraith: { lines: ["Listen. It wails before it comes. Turn when you hear it, and strike where it lands."] },
    brave: { lines: ["Everyone can. Until they can't. Go on, then."] },
  },
};

/** Odo of the Gilded Ox: a talker; rumours are his trade as much as stew. */
const odo: Graph = {
  npc: "odo",
  start: [{ if: { flag: "finlay" }, to: "after" }, { to: "hello" }],
  nodes: {
    hello: {
      lines: ["The Ox serves stew to the watch and roast to anyone who pays."],
      choices: [
        { text: "Heard anything worth hearing?", to: "rumour" },
        { text: "What's the corner seat about?", to: "seat" },
        { text: "Just the stew, thanks.", to: null },
      ],
    },
    after: {
      lines: ["Somebody finally sat in the corner seat. Nothing happened. I'm almost disappointed."],
      choices: [{ text: "Heard anything worth hearing?", to: "rumour" }, { text: "Goodbye, Odo.", to: null }],
    },
    seat: { lines: ["That was Finlay's. Nobody's told the seat. Don't sit in it."] },
    rumour: {
      lines: [],
      pick: [
        "Carters on the Kingsroad say there's a pack out by the far woods at night, led by a warg the size of a pony. Dead wolves run with it.",
        "A shepherd swore he saw archers among the old graves by the east road. Skeletons, he said, with good aim.",
        "Brother Ivo says a wraith walks the west fields some nights. Not every night. That's what frightens him.",
        "The mine's worse than it was. Spiders in the timber, bats in the shafts, and something that dissolves boots.",
        "A hunter came through from Blackwood with a broodmother's heart in a jar. Said it was still beating. I made him drink outside.",
      ],
      choices: [{ text: "Another?", to: "rumour" }, { text: "That's enough for one night.", to: null }],
    },
  },
};

/** Brother Ivo of the Church of the March: gentle, frightened of the dead, knows their ways. */
const ivo: Graph = {
  npc: "ivo",
  start: [
    { if: { killed: [["wraith"], 1] }, to: "slain" },
    { if: { killed: [DEAD, 1] }, to: "met" },
    { to: "hello" },
  ],
  nodes: {
    hello: {
      lines: ["The March keeps its dead. We only ask that they stay asleep."],
      choices: [
        { text: "Do they not?", to: "dead" },
        { text: "Bless me, Brother.", to: "bless" },
        { text: "Peace, Brother.", to: null },
      ],
    },
    dead: {
      lines: ["Not after dark. Not lately. Archers among the graves, wolves with no breath in them, and worse: wraiths."],
      choices: [{ text: "What is a wraith?", to: "wraith" }, { text: "I'll put them back down.", to: "resolve" }],
    },
    wraith: {
      lines: ["A grief with no one left to hold it. It cannot stand being seen, so it moves when you look. Listen for its wail, then turn."],
      choices: [{ text: "I'll put them back down.", to: "resolve" }, { text: "Thank you.", to: null }],
    },
    resolve: { lines: ["Then go with the March. And don't take what they carry lightly. Grave dust is someone."] },
    bless: { lines: ["May the road be short and the night shorter."] },
    met: {
      lines: ["You've met them, haven't you. You have the look."],
      choices: [{ text: "What is a wraith?", to: "wraith" }, { text: "They're resting again.", to: "resolve" }],
    },
    slain: {
      lines: ["You laid a wraith to rest? Then someone's grief is finished. I'll light a candle for whoever it was."],
      choices: [{ text: "Thank you, Brother.", to: null }],
    },
  },
};

/** Watchman Dunn at Harrenvale's west gate: tired, superstitious, keeps a tally of what he has seen. */
const watch1: Graph = {
  npc: "watch1",
  start: [{ if: { night: true }, to: "night" }, { to: "day" }],
  nodes: {
    day: {
      lines: [],
      pick: ["West gate. Carts in, carts out.", "Keep your blade sheathed inside the walls.", "Nothing to report. That's how I like it."],
      choices: [{ text: "What happens out there at night?", to: "warn" }, { text: "Carry on.", to: null }],
    },
    night: {
      lines: ["Gate's shut to carts after dusk. You can go out. I wouldn't."],
      choices: [{ text: "Why not?", to: "warn" }, { text: "I'll be careful.", to: null }],
    },
    warn: {
      lines: ["Howling, south-west, past the old road. A warg, and dead wolves behind it. Bats over the east fields.", "Don't fight the pack in the open. Get your back to something."],
      choices: [{ text: "Thanks for the warning.", to: null }],
    },
  },
};

/** These, and everybody with a file of their own (data/folk), which may also add to one of these. */
export const DIALOGUES: Record<string, Graph> = withFolk({ sera, mara, bramble, odo, ivo, watch1 }, FOLK);
