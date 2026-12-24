/**
 * VOICE-03: Old Penn, beekeeper. He is the bees' messenger, not their owner: they vote, they hold grudges, and what he
 * ought to say himself he lets them say. Telling them who has been born and who has died is the one thing he never
 * jokes about. He has asked Mabry for his ladder every spring for forty years.
 */
import type { Choice } from "../../systems/dialogue/dialogue.ts";
import type { Folk } from "../../systems/dialogue/folk.ts";
import { askAbout, otherwise } from "./goat.ts";

const ASKS: Choice[] = [
  { text: "How did I do in the vote?", to: "vote" },
  { text: "Do you really talk to them?", to: "tell" },
  { text: "Slow and quiet. I'll remember.", to: null },
];

export const penn: Folk = {
  id: "penn",
  first: [
    "Stand still a moment. They like a good look at a new face.",
    "There. That's you voted on. You can breathe.",
  ],
  start: [{ if: { flag: "cookie" }, to: "after" }, { to: "hello" }],
  nodes: {
    hello: {
      hub: true,
      lines: [],
      pick: [
        "The hives are restless since the castle started singing again.",
        "Smoke and I fall out. Bees and I don't.",
        "The near hive's not speaking to the far hive. I carry messages.",
        "They've asked me to say you walk too fast.",
      ],
      choices: ASKS,
    },
    after: {
      hub: true,
      lines: [],
      pick: [
        "Smoke and I fall out. Bees and I don't.",
        "They've forgiven the castle. They've not forgiven Bramble.",
        "They were out before the light this morning, the lot of them, humming. I'd forgotten they knew that one.",
      ],
      choices: ASKS,
    },
    vote: {
      lines: ["You got in. It was close. Somebody raised the matter of your boots."],
      choices: [
        { text: "What about my boots?", to: "boots" },
        { text: "What else do they vote on?", to: "motions" },
        { text: "Do you get a vote?", to: "count" },
      ],
    },
    boots: { lines: ["They didn't say. They all just looked down at once."] },
    motions: {
      lines: ["Captain Bramble, mostly. It's never close."],
      choices: [
        { text: "What did he do to them?", to: "smoke" },
        { text: "Poor Bramble.", to: null },
      ],
    },
    smoke: {
      lines: [
        "He came to help with the honey. He brought a torch. We don't discuss it.",
        "They do. Every morning.",
      ],
    },
    count: { lines: ["I count them. It's an honour just to count."] },
    tell: {
      lines: [
        "When somebody's born here, or dies, I knock on the hive and tell them. If nobody tells them, they leave.",
        "You say it plain. You say the name. They stop a moment. Then they go back to work.",
      ],
      choices: [
        { text: "Who was the last you told them about?", to: "last" },
        { text: "What did you tell them about me?", to: "me" },
        { text: "It's a good custom.", to: "manners" },
      ],
    },
    last: {
      lines: ["My wife. Nine winters back. I knocked, and I couldn't get it said.", "They stayed anyway."],
    },
    me: { lines: ["That you came with no name on you. They said to leave a space for it."] },
    manners: { lines: ["It's only manners."] },
    ladder: {
      lines: [
        "Forty years Mabry's had it. I ask for it back every spring.",
        "I've not needed a ladder since I was fifty. It's the asking.",
      ],
      choices: [
        { text: "Mabry said much the same.", to: "same" },
        { text: "I'll leave you to it.", to: null },
      ],
      effect: { remember: ["penn_ladder"] },
    },
    same: {
      lines: ["Did Mabry. And what were the words, exactly?"],
      choices: [
        { text: "That you should keep asking.", to: "keep" },
        { text: "I forget.", to: "forget" },
      ],
    },
    keep: { lines: ["Right. Well. It's a while till spring. I might go round tomorrow."] },
    forget: { lines: ["If it comes back to you. It's the bees that want to know."] },
    goat: {
      lines: [
        "She came and stood by the hives. They didn't sting her. They moved over.",
        "Thirty years. They've never once moved over for me.",
      ],
      choices: [
        { text: "Which way did she go?", to: "goat_way" },
        { text: "What do the bees think?", to: "goat_bees" },
        { text: "Somebody ought to tell Harl.", to: "goat_harl" },
      ],
      effect: { remember: ["goat_penn"] },
    },
    goat_way: { lines: ["Round by the well, with her own rope in her mouth. In no hurry. I'd have offered to carry it."] },
    goat_bees: { lines: ["They think I should tell Harl. I think they should. We're not speaking, today."] },
    goat_harl: { lines: ["Aye. Somebody ought. Was there anything else?"] },
  },
  topics: [
    { text: "Harl's lost his goat.", to: "goat", if: askAbout("penn") },
    { text: "Mabry has a ladder of yours.", to: "ladder", if: { said: "mabry_ladder", notSaid: "penn_ladder", all: [otherwise("penn")] } },
  ],
  remarks: {
    hurt: ["You're bleeding. Honey on that, and a clean cloth. Don't tell them what it's for."],
    storm: ["Come away from the hives in this. They blame whoever's nearest."],
    rain: ["They don't fly in the rain. They sit in and talk about us."],
    snow: ["They keep warm by shivering, all in a ball. I've had winters like that."],
    fog: ["Walk where I walk. They know my boots. They're undecided on yours."],
    night: ["They're asleep. Every one. If you must shout, go and do it at Bramble."],
    dawn: ["First one's out. She does a wee circle, to see if we're all still here. We are."],
  },
  notices: [
    { id: "goat_truth", if: { said: "goat_truth" }, line: "You told Harl. Good. I knocked and told the bees. They went quiet for him." },
    { id: "goat_lie", if: { said: "goat_lie" }, line: "I'd to tell the bees about Harrenvale. They know fine it's not true. They've agreed to say nothing." },
    { id: "goat_share", if: { said: "goat_share" }, line: "I went by Mabry's to ask for my ladder, and stayed for supper. I forgot to ask." },
    { id: "falls1", if: { flag: "falls:1" }, line: "I told the bees you were dead. Now I've to go and tell them you're not. They'll want to know why." },
    { id: "falls3", if: { flag: "falls:3" }, line: "They've stopped going quiet when you die. It's nothing personal. It's the third time." },
    { id: "bear", if: { killed: [["bear"], 1] }, line: "That bear was into the second hive. They'd like it known they had him worried." },
    { id: "home", if: { flag: "home" }, line: "You've a house now. Put something flowering by the door. They'll be passing. It's only polite." },
    { id: "party", if: { flag: "party" }, line: "That's a lot of boots at once. They'll want a meeting." },
    { id: "away", if: { flag: "away:7" }, line: "You've been gone. They asked after you. One of them did." },
  ],
  byes: ["Slower. There you go.", "If one lands on you, be flattered.", "Mind the ladder. No. There isn't one."],
  hails: {
    day: ["They've stopped talking. They do that when you come by."],
    morning: ["Good morning. Not so loud. They're only just up."],
    noon: ["Too warm to argue. Even with Mabry."],
    evening: ["They've counted themselves in. You do the same."],
  },
};
