/**
 * VOICE-03: Captain Bramble. He is the whole of the watch: the roster has one name on it and he takes minutes of
 * meetings with himself. Procedure is what he has instead of twenty men. He is frightened every night, and goes out
 * every night. His conversation is in data/dialogues.ts; these are the things he can be asked besides.
 */
import type { Folk } from "../../systems/dialogue/folk.ts";
import { askAbout, otherwise } from "./goat.ts";

export const bramble: Folk = {
  id: "bramble",
  first: [
    "Halt. Good. People don't, as a rule.",
    "Name? None. Right. There isn't a box for that.",
  ],
  nodes: {
    roster: {
      lines: ["I'll read you the roster. Bramble. That's the roster.", "We meet on the first of the month. I take the minutes."],
      choices: [
        { text: "What was in the last minutes?", to: "minutes" },
        { text: "Have you tried recruiting?", to: "recruit" },
        { text: "Was it always just you?", to: "five" },
        { text: "I feel safer already.", to: "safer" },
      ],
      effect: { remember: ["bramble_roster"] },
    },
    minutes: { lines: ["Present, Bramble. Item one, the gate. Item two, whether to have an item two. I abstained."] },
    recruit: { lines: ["I put up a notice. Somebody wrote 'no' on it. In very good handwriting."] },
    five: {
      lines: ["There were five of us, once. I still read them out, on the first of the month. It's only polite."],
      choices: [
        { text: "Would you read them to me?", to: "five_read" },
        { text: "It's good of you, Captain.", to: null },
      ],
    },
    five_read: { lines: ["Dunstan. Hamish. Big Rab. Wee Rab. Bramble. Present."] },
    safer: { lines: ["Do you? Do you really? I'll put that in the minutes."] },
    fear: {
      lines: ["Every night. It's why I keep walking. If I stand still, the buckles rattle."],
      choices: [
        { text: "You still go out.", to: "fear_out" },
        { text: "I won't tell anyone.", to: "fear_kept" },
      ],
      effect: { remember: ["bramble_fear"] },
    },
    fear_out: { lines: ["Well. I'm on the roster."] },
    fear_kept: { lines: ["No. Thank you. Carry on."] },
    goat: {
      lines: ["I challenged her at the north lane. Halt, I said. Who goes there?", "She looked at me until I told her."],
      choices: [
        { text: "Did you write it down?", to: "goat_report" },
        { text: "Which way did she go?", to: "goat_way" },
        { text: "Have you told Harl?", to: "goat_harl" },
      ],
      effect: { remember: ["goat_bramble"] },
    },
    goat_report: { lines: ["Suspect proceeded at a walk. Suspect looked back, once. Officer hid."] },
    goat_way: { lines: ["North lane, the well, then the workshop end. I followed at a distance. I believe she allowed it."] },
    goat_harl: { lines: ["I went round to. He was brushing her blanket. I said I'd come about the hinges."] },
  },
  topics: [
    { text: "Harl's lost his goat, Captain.", to: "goat", if: askAbout("bramble") },
    { text: "Who else is in the watch?", to: "roster", if: { notSaid: "bramble_roster", all: [otherwise("bramble")] } },
    { text: "Are you not scared out here?", to: "fear", if: { night: true, notSaid: "bramble_fear" } },
  ],
  remarks: {
    hurt: ["You're wounded. Sit down. I'll stand guard over you. Facing the other way."],
    storm: ["If the lightning hits the spear, I'm to let go of it. That's the whole drill."],
    rain: ["Wet watch. This cape weighs more than I do. Carry on."],
    snow: ["Snow shows you what's been round the wall in the night. I've stopped looking."],
    fog: ["I've guarded the gate in this fog for two hours. It turns out it's Edda's."],
    night: ["If I shout run, you run. If I stop shouting, run faster."],
    dawn: ["That's another night nobody got in. I'll write it down. I like writing that one."],
  },
  notices: [
    { id: "goat_truth", if: { flag: "after:goat_truth" }, line: "I've closed the file on the goat. I've opened a small one on Harl. I'm to look in." },
    { id: "goat_lie", if: { flag: "after:goat_lie" }, line: "Harl says she's joined the watch at Harrenvale. I've written to ask if I outrank her. No answer. I'm taking that as a yes." },
    { id: "goat_share", if: { flag: "after:goat_share" }, line: "I stand at Mabry's window of an evening, now. The three of them round that fire. For security." },
    { id: "falls1", if: { flag: "falls:1" }, line: "I'd you down as dead. There's a form for that. There's no form for this." },
    { id: "falls4", if: { flag: "falls:4" }, line: "I keep writing you up as deceased. I've started leaving the date off." },
    { id: "wolves", if: { killed: [["wolf"], 5] }, line: "That's a fair few wolves. I've drawn you a certificate. The wolf on it came out a bit like a horse." },
    { id: "bare", if: { flag: "bare", level: 4 }, line: "No armour? I've a spear, and I still go the long way round Edda's rabbit." },
    { id: "level", if: { level: 7 }, line: "You're better at this than I am. I've not minuted that." },
    { id: "home", if: { flag: "home" }, line: "I've put your place on my round. It adds four minutes. I was glad of them." },
    { id: "party", if: { flag: "party" }, line: "That many of you is a gathering. A gathering wants a permit. Stay as long as you like." },
    { id: "away", if: { flag: "away:7" }, line: "You've been gone. I kept the gate. Well. I kept near the gate." },
  ],
  byes: ["Dismissed. Please.", "Mind how you go. I'm serious. There's a hole.", "As you were. Whatever that was."],
  hails: {
    day: ["Halt. No, carry on. I'm practising."],
    morning: ["Nobody died. Good morning."],
    noon: ["Nothing to report. I've reported it."],
    evening: ["Who goes there? Oh. Good."],
  },
};
