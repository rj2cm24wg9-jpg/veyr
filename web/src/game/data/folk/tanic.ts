/**
 * VOICE-03: Tanic, workshop lane. Careful, educated English and hardly a contraction. He counts things, and answers
 * exactly the question that was asked, which is all that is funny about him. Everybody has a theory about what he did
 * before; he denies each with the same calm, and does not say. He does not lie: he goes quiet. He is afraid of being
 * thanked. The first quests are his (Game.ts talkTo), and this is how he talks once they are done.
 */
import type { Choice } from "../../systems/dialogue/dialogue.ts";
import type { Folk } from "../../systems/dialogue/folk.ts";
import { MORE_LINES } from "../../content.ts";
import { askAbout, otherwise } from "./goat.ts";

const ASKS: Choice[] = [
  { text: "What did you do before this?", to: "before" },
  { text: "How do you stay so calm?", to: "calm" },
  { text: "I'll be on my way.", to: null },
];

export const tanic: Folk = {
  id: "tanic",
  start: [{ if: { flag: "cookie" }, to: "after" }, { to: "hello" }],
  nodes: {
    hello: { hub: true, lines: [], pick: MORE_LINES.tanicAfter, choices: ASKS },
    after: { hub: true, lines: [], pick: MORE_LINES.tanicCookie, choices: ASKS },
    before: {
      lines: ["People ask that. What have you heard?"],
      choices: [
        { text: "That you were a hangman.", to: "before_knots" },
        { text: "That you were a dancing master.", to: "before_ice" },
        { text: "That it's none of my business.", to: "before_right" },
      ],
    },
    before_knots: { lines: ["No. I am often asked about the knots."] },
    before_ice: { lines: ["No. Mabry once saw me cross the ice by the well. I understand the confusion."] },
    before_right: { lines: ["That is the most accurate one yet."] },
    calm: {
      lines: ["I count. Most things are smaller once they have a number. There are four hundred and ten stakes in that palisade. One is loose."],
      choices: [
        { text: "Which one?", to: "calm_loose" },
        { text: "And what number am I?", to: "calm_one" },
        { text: "I'll try that.", to: null },
      ],
    },
    calm_loose: { lines: ["The one Captain Bramble leans on. I have told him. He leans more gently."] },
    calm_one: { lines: ["One. I would notice if it were none."] },
    stone: {
      lines: ["A stone. I keep it in my left pocket. When you go out, I move it to the right. When you come home, I move it back."],
      choices: [
        { text: "And if I don't come home?", to: "stone_then" },
        { text: "You worry about me.", to: "stone_worry" },
      ],
      effect: { remember: ["tanic_stone"] },
    },
    stone_then: { lines: ["Then it is a stone."] },
    stone_worry: { lines: ["I count. It is not the same thing. It is very nearly the same thing."] },
    joke: {
      lines: ["I made a joke once. In spring. It was not well attended."],
      choices: [
        { text: "Tell it to me.", to: "joke_bench" },
        { text: "I'd have come.", to: "joke_seat" },
      ],
      effect: { remember: ["tanic_joke"] },
    },
    joke_bench: {
      lines: ["It was about a bench. The first half was sound."],
      choices: [
        { text: "And the second half?", to: "joke_half" },
        { text: "I'm sorry I missed it.", to: null },
      ],
    },
    joke_half: { lines: ["Captain Bramble sat on it."] },
    joke_seat: { lines: ["I would have saved you a seat. There were eleven."] },
    thanks: {
      lines: ["You made the knife. I stood next to it."],
      choices: [
        { text: "Thank you anyway.", to: "thanks_again" },
        { text: "Forget I spoke.", to: "thanks_forget" },
      ],
      effect: { remember: ["tanic_thanks"] },
    },
    thanks_again: { lines: ["It was a good knife. Please do not do that again."] },
    thanks_forget: { lines: ["Thank you."] },
    goat: {
      lines: ["I have seen her. She was carrying her own rope. I said good evening.", "She stopped, and looked at my work. I measured it again. She was right."],
      choices: [
        { text: "Have you told Harl?", to: "goat_harl" },
        { text: "Where was she going?", to: "goat_way" },
        { text: "You took advice from a goat?", to: "goat_advice" },
      ],
      effect: { remember: ["goat_tanic"] },
    },
    goat_harl: { lines: ["He asked if I had seen a lost goat. I had not. This one knew exactly where she was going."] },
    goat_way: { lines: ["Past me, to the next door, and in. Nobody had asked. So I had not said."] },
    goat_advice: { lines: ["I take advice from anyone who is right."] },
  },
  topics: [
    { text: "Did Harl's goat come past here?", to: "goat", if: askAbout("tanic") },
    { text: "What's that in your pocket, Tanic?", to: "stone", if: { notSaid: "tanic_stone", all: [otherwise("tanic")] } },
    { text: "Do you ever laugh, Tanic?", to: "joke", if: { said: "tanic_stone", notSaid: "tanic_joke", all: [otherwise("tanic")] } },
    { text: "Thank you. For the knife.", to: "thanks", if: { flag: "cookie", said: "tanic_joke", notSaid: "tanic_thanks", all: [otherwise("tanic")] } },
  ],
  remarks: {
    hurt: ["You are bleeding. Sit down. Then eat something. In that order."],
    storm: ["Count from the flash. That was under four. I would come inside."],
    rain: ["It is raining. I have nothing to add."],
    snow: ["Snow. Now we shall all know who visits whom."],
    fog: ["I can see nine stakes of the palisade. Yesterday I could see them all. Stay close."],
    night: ["There are eight lanterns. Do not go further than the eighth."],
    dawn: ["You are early. Or I am late. No. You are early."],
  },
  notices: [
    { id: "goat_truth", if: { flag: "after:goat_truth" }, line: "Harl asked me how far it is to Mabry's. Thirty-one paces. He had thought it was further." },
    { id: "goat_lie", if: { flag: "after:goat_lie" }, line: "Harl asked me if it was true, about Harrenvale. I said she had the walk for it. That part is true." },
    { id: "goat_share", if: { flag: "after:goat_share" }, line: "I hear them from my bench, both at once. As far as I can follow, the miller has eaten the egg." },
    { id: "falls1", if: { flag: "falls:1" }, line: "You died. Your supper is cold." },
    { id: "falls5", if: { flag: "falls:5" }, line: "You died again. I keep a tally. I should like to put it down." },
    { id: "stone", if: { flag: "stone", level: 4 }, line: "You still carry stone. It was meant to last you a week. I am pleased, and a little worried." },
    { id: "home", if: { flag: "home" }, line: "You have a bed of your own now. Good. I counted the stitches. One is not pulling its weight." },
    { id: "party", if: { flag: "party", said: "tanic_stone" }, line: "You have brought friends. I shall need more pockets." },
    { id: "away", if: { flag: "away:7", said: "tanic_stone" }, line: "You were gone some time. I have had to mend the right pocket." },
    { id: "days", if: { flag: "away:7", notSaid: "tanic_stone" }, line: "You were gone some days. I have the number, if you want it." },
  ],
  byes: ["Your left boot is looser than your right.", "Come back. I have already counted you.", "I shall be here. I generally am."],
  hails: {
    day: ["You are upright. Good."],
    morning: ["You slept. It shows."],
    noon: ["You have not eaten. I can tell from the walk."],
    evening: ["Still in one piece. I looked."],
  },
};
