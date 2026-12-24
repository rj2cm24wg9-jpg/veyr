/**
 * VOICE-03: Wren (`child1`), about nine. Leads, plans, negotiates; sells secrets by the crown and marks your fighting out
 * of ten. Cheeky, never menacing, and frightened of the castle, which is nobody's business. Bryn (bryn.ts) is the other
 * half of the firm. No line says whether either of them is a girl or a boy.
 */
import type { Choice } from "../../systems/dialogue/dialogue.ts";
import type { Folk } from "../../systems/dialogue/folk.ts";
import { MORE_LINES } from "../../content.ts";
import { askAbout, otherwise } from "./goat.ts";

const ASKS: Choice[] = [
  { text: "How's my score?", to: "marks" },
  { text: "What do you two get up to?", to: "trade" },
  { text: "I'll leave you to it.", to: null },
];

export const wren: Folk = {
  id: "child1",
  first: ["We've been watching you. Four out of ten.", "It was a three. Bryn felt sorry for you."],
  start: [{ if: { flag: "cookie" }, to: "after" }, { to: "hello" }],
  nodes: {
    hello: { hub: true, lines: MORE_LINES.child, choices: ASKS },
    after: {
      hub: true,
      lines: [],
      pick: [...MORE_LINES.childAfter, "Bryn sleeps with the window open now. I've not even teased about it."],
      choices: ASKS,
    },
    marks: {
      lines: ["You swing like you're cutting bread. You get a point every time you get up again."],
      choices: [
        { text: "What would make it better?", to: "marks_shout" },
        { text: "What did Captain Bramble get?", to: "marks_two" },
        { text: "Who's a ten?", to: "marks_ten" },
      ],
    },
    marks_shout: { lines: ["Shout something. The good ones all shout something."] },
    marks_two: { lines: ["Two. He dropped his spear. Then he said sorry to it."] },
    marks_ten: { lines: ["Nobody's a ten. Sera's a ten. Don't tell her, she'll go funny."] },
    trade: {
      lines: ["We sell secrets. It's a crown. Two, if it's a good one."],
      choices: [
        { text: "What's a good one?", to: "trade_good" },
        { text: "Who buys them?", to: "trade_mabry" },
        { text: "Give me a free one.", to: "trade_free" },
      ],
    },
    trade_good: { lines: ["That'd be telling. That'd be two crowns."] },
    trade_mabry: {
      lines: ["Mabry, mostly. Every week. It's always the same one."],
      choices: [
        { text: "What's the secret?", to: "trade_same" },
        { text: "I'd best be going.", to: null },
      ],
    },
    trade_same: { lines: ["Whether Penn's still on about the ladder. He always is. It's the easiest crown we make."] },
    trade_free: { lines: ["Captain Bramble practises saying halt. To the well. The well's not scared either."] },
    box: { lines: ["No. We only sing so we can't hear it."], effect: { remember: ["wren_box"] } },
    goat: {
      lines: ["We know where she is. We've known the whole time. It's two crowns."],
      choices: [
        { text: "I'm not paying for a goat.", to: "goat_free" },
        { text: "I'll ask Bryn, then.", to: "goat_bryn" },
        { text: "Why not just tell Harl?", to: "goat_harl" },
      ],
      effect: { remember: ["goat_wren"] },
    },
    goat_free: { lines: ["Then we never saw her go up the workshop lane. And we never saw her knock. With her head."] },
    goat_bryn: { lines: ["Don't ask Bryn. Bryn's got an honest face. It's a problem."] },
    goat_harl: { lines: ["We went to. He gave us her apples. We gave ourselves nought out of ten."] },
  },
  topics: [
    { text: "Harl's lost his goat.", to: "goat", if: askAbout("wren") },
    { text: "Are you scared of the castle?", to: "box", if: { notFlag: "cookie", notSaid: "wren_box", all: [otherwise("wren")] } },
  ],
  remarks: {
    hurt: ["That's blood. Minus one."],
    storm: ["I'm not scared. Bryn's scared. Can we stand with you?"],
    rain: ["We're racing to see who gets wettest. Bryn's cheating. Bryn's in the trough."],
    snow: ["Nobody's stepped in this bit yet. Don't you dare."],
    fog: ["We're playing hide and seek. I've been winning since breakfast. Bryn?"],
    night: ["We're not out. You never saw us. That's a crown."],
    dawn: ["We were up before the bell. So nobody can tell us to get up."],
  },
  notices: [
    { id: "goat_truth", if: { flag: "after:goat_truth" }, line: "You told Harl. For nothing. You've ruined the market." },
    { id: "goat_lie", if: { flag: "after:goat_lie" }, line: "The watch at Harrenvale. That's the best lie we've ever heard. Eight out of ten." },
    { id: "goat_share", if: { flag: "after:goat_share" }, line: "Harl and Mabry tell each other everything now. For free. We might have to go into turnips." },
    { id: "falls1", if: { flag: "falls:1" }, line: "You died. Bryn acted it out, with the noises. Nine out of ten." },
    { id: "falls3", if: { flag: "falls:3" }, line: "You've died better than that." },
    { id: "six", if: { level: 5 }, line: "Six, now. You've stopped shutting your eyes." },
    { id: "eight", if: { level: 10 }, line: "Eight. We had a meeting about it." },
    { id: "home", if: { flag: "home" }, line: "Is that where you live now? What time do you go out?" },
    { id: "party", if: { flag: "party" }, line: "We've marked your friends. One of them's better than you. It's a crown to know which." },
    { id: "away", if: { flag: "away:7" }, line: "You missed loads. We can tell you. It's a crown a day." },
  ],
  byes: ["Shout something next time!", "We're still watching.", "Do the roll. It's worth half a point."],
  hails: {
    day: ["Do the roll!"],
    morning: ["We've been up for hours!"],
    noon: ["What've you got? Is it pie?"],
    evening: ["Five more minutes!"],
  },
};
