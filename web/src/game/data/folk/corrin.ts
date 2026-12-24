/**
 * VOICE-03: Corrin, trader. Quick, warm, shameless, and scrupulously honest about being dishonest. Everything is the last
 * one. He keeps the good leather back for Sera, who has bought nothing in six years, and lies only to himself about
 * why. What he is afraid of is the road staying shut.
 */
import type { Choice } from "../../systems/dialogue/dialogue.ts";
import type { Folk } from "../../systems/dialogue/folk.ts";
import { askAbout, otherwise } from "./goat.ts";

const ASKS: Choice[] = [
  { text: "Is any of this honest?", to: "honest" },
  { text: "Just looking.", to: null },
];
const LAST = "That's the last one of those. Don't look behind me.";
const HONEST = "Trade's honest here. Mostly.";

export const corrin: Folk = {
  id: "corrin",
  first: [
    "Hello there! Corrin. You've the look of somebody with nothing at all, and I've the very thing for that.",
    "That's the last one, so it is. So's that one.",
  ],
  start: [{ if: { flag: "gate" }, to: "open" }, { to: "hello" }],
  nodes: {
    hello: {
      hub: true,
      lines: [],
      pick: [HONEST, "Bone for bandages, leather for copper. The road's closed, so I deal in what walks.", LAST],
      choices: ASKS,
    },
    open: {
      hub: true,
      lines: [],
      pick: [HONEST, "First cart through from Harrenvale, and I nearly wept. It was turnips.", LAST],
      choices: ASKS,
    },
    honest: {
      lines: ["Every word of it. I never lie about the goods. I'm only careful where I stop talking."],
      choices: [
        { text: "That bow?", to: "bow" },
        { text: "That pick?", to: "pick" },
        { text: "The bandages?", to: "bandage" },
        { text: "I believe you.", to: null },
      ],
      effect: { remember: ["corrin_honest"] },
    },
    bow: {
      lines: ["That bow has never missed."],
      choices: [
        { text: "Never?", to: "bow_never" },
        { text: "Impressive.", to: null },
      ],
    },
    bow_never: {
      lines: ["It's never been shot."],
      choices: [
        { text: "And the pick?", to: "pick" },
        { text: "I'll think about it.", to: null },
      ],
    },
    pick: {
      lines: ["Hard as stone, that pick."],
      choices: [
        { text: "It is stone.", to: "pick_stone" },
        { text: "I can see that.", to: null },
      ],
    },
    pick_stone: {
      lines: ["There you are, now. Not one word of a lie."],
      choices: [
        { text: "And the bandages?", to: "bandage" },
        { text: "I'll think about it.", to: null },
      ],
    },
    bandage: {
      lines: ["Hardly used, that one."],
      choices: [
        { text: "Hardly?", to: "bandage_hardly" },
        { text: "I'll take my chances.", to: null },
      ],
    },
    bandage_hardly: { lines: ["Once. He'd no need of it for long."] },
    leather: {
      lines: ["What leather? Oh, that leather. That's only put by, six years now, in case a hunter might want it."],
      choices: [
        { text: "There's only one hunter here.", to: "leather_one" },
        { text: "Have you asked her?", to: "leather_asked" },
        { text: "I never saw it.", to: "leather_never" },
      ],
      effect: { remember: ["corrin_leather"] },
    },
    leather_one: { lines: ["Is there? Do you know, I'd never counted."] },
    leather_asked: { lines: ["I told her once it was a cold morning. She said, it is. I was no use to anybody for a week."] },
    leather_never: { lines: ["And that's why you'll always get the last one."] },
    road: { lines: ["Then I'm only a man in a field with a table. Would you ever buy something?"], effect: { remember: ["corrin_road"] } },
    goat: {
      lines: ["Agnes? She'd an account with me. Two pies, a scarf and most of a ledger.", "She ate the page with her name on it. I've never admired anybody more."],
      choices: [
        { text: "You gave a goat credit?", to: "goat_credit" },
        { text: "Where is she now?", to: "goat_way" },
        { text: "Does Harl know?", to: "goat_harl" },
      ],
      effect: { remember: ["goat_corrin"] },
    },
    goat_credit: { lines: ["She'd her own rope. I've lent on less."] },
    goat_way: { lines: ["She's taken her custom up the workshop end. No. No, I stopped in the wrong place there."] },
    goat_harl: { lines: ["He came in to pay her bill. Asked was she eating well. I told him she was in credit."] },
  },
  topics: [
    { text: "Harl's lost his goat.", to: "goat", if: askAbout("corrin") },
    { text: "What if the road never opens?", to: "road", if: { notFlag: "gate", notSaid: "corrin_road", all: [otherwise("corrin")] } },
    { text: "What's that leather at the back?", to: "leather", if: { said: "corrin_honest", notSaid: "corrin_leather", all: [otherwise("corrin")] } },
  ],
  remarks: {
    hurt: ["You're hurt! I've a bandage. It's the last one. I've forty. Sit down."],
    storm: ["Grand drying weather! Would you ever hold the other end of this stall?"],
    rain: ["I don't mind rain. Nobody ever bought a hat in the sun."],
    snow: ["I've put up the price of socks. I'm not ashamed. I'm warm."],
    fog: ["You can't see a thing, can you? Feel that cloth, now, and tell me it isn't silk."],
    night: ["I'm shut. What do you need?"],
    dawn: ["First customer of the day. That's lucky. For one of us."],
  },
  notices: [
    { id: "goat_truth", if: { flag: "after:goat_truth" }, line: "You told Harl straight, so. He came in after and bought a turnip. One turnip. I let him haggle." },
    { id: "goat_lie", if: { flag: "after:goat_lie" }, line: "Harl has me sending parcels to her at Harrenvale. I take them the long way round, out of respect. It's thirty paces." },
    { id: "goat_share", if: { flag: "after:goat_share" }, line: "I've sold Harl and Mabry a second chair. I even told them about the leg." },
    { id: "falls1", if: { flag: "falls:1" }, line: "They told me you were dead! I'd a sale on, in your memory. It went very well." },
    { id: "falls3", if: { flag: "falls:3" }, line: "I've had to stop the sales when you die. People were waiting for them." },
    { id: "bare", if: { flag: "bare", level: 3 }, line: "You've no armour on. I'm saying nothing. I'm only standing beside some leather." },
    { id: "rich", if: { has: ["coin_crown", 150] }, line: "You're jingling. It's a lovely sound. Bring it over here to me." },
    { id: "home", if: { flag: "home" }, line: "You've a place of your own! A place needs things. I'm only passing on what it told me." },
    { id: "party", if: { flag: "party" }, line: "You've friends! Then I've the last one of everything. One each." },
    { id: "away", if: { flag: "away:7" }, line: "There you are! I'd a thing put by for you. I've sold it. But I'd it put by." },
  ],
  byes: ["Tell nobody my prices!", "Come back with friends! Rich ones.", "Go on, so. Tomorrow's prices are worse!"],
  hails: {
    day: ["Last one! Last one again tomorrow!"],
    morning: ["Everything's new today! To you."],
    noon: ["I'm not asleep. I'm resting the stock."],
    evening: ["Closing! In a while."],
  },
};
