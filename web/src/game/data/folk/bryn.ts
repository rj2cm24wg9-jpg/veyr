/**
 * VOICE-03: Bryn (`child2`), about seven. Trails after Wren (wren.ts), tells the truth at the wrong moment, and is
 * always hungry. No line says whether either of them is a girl or a boy.
 */
import type { Choice } from "../../systems/dialogue/dialogue.ts";
import type { Folk } from "../../systems/dialogue/folk.ts";
import { MORE_LINES } from "../../content.ts";
import { askAbout, otherwise } from "./goat.ts";

const ASKS: Choice[] = [
  { text: "What are you not to tell me?", to: "well" },
  { text: "Are you hungry?", to: "hungry" },
  { text: "Off you go, then.", to: null },
];
const HIDING = "I'm hiding. I've been hiding since breakfast. Nobody's come.";

export const bryn: Folk = {
  id: "child2",
  first: ["Wren says I'm not to talk to you till we've agreed a price. Hello."],
  start: [{ if: { flag: "cookie" }, to: "after" }, { to: "hello" }],
  nodes: {
    hello: {
      hub: true,
      lines: [],
      pick: [...MORE_LINES.child, HIDING, "Have you any food? I'm not hungry. I'm only asking."],
      choices: ASKS,
    },
    after: {
      hub: true,
      lines: [],
      pick: [...MORE_LINES.childAfter, HIDING, "It doesn't sing at night now. Wren still holds my hand. I've not said anything."],
      choices: ASKS,
    },
    well: {
      lines: ["I'm not to say Wren fell down the well. I'm not to say it was twice."],
      choices: [
        { text: "Twice?", to: "well_twice" },
        { text: "I won't tell a soul.", to: "well_rope" },
      ],
    },
    well_twice: { lines: ["The second time was to get the bucket."] },
    well_rope: { lines: ["You can tell them I held the rope. I held it the whole time."] },
    hungry: {
      lines: ["I've had my breakfast. I've had it three times. Edda gives me soup if I look sad."],
      choices: [
        { text: "How sad?", to: "hungry_sad" },
        { text: "Three breakfasts?", to: "hungry_three" },
      ],
    },
    hungry_sad: { lines: ["Like this. It's good, isn't it?"] },
    hungry_three: { lines: ["There's a lot of houses."] },
    box: { lines: ["Wren says there's nothing in there. Wren holds my hand when it sings, though."], effect: { remember: ["bryn_box"] } },
    goat: {
      lines: ["She's at Mabry's. I wasn't to say that. That was two crowns."],
      choices: [
        { text: "How do you know?", to: "goat_ear" },
        { text: "I won't tell Wren.", to: "goat_red" },
      ],
      effect: { remember: ["goat_bryn"] },
    },
    goat_ear: { lines: ["I put my ear on the door, and she breathed in it."] },
    goat_red: { lines: ["Wren'll know. My ears go red."] },
  },
  topics: [
    { text: "Harl's lost his goat.", to: "goat", if: askAbout("bryn") },
    { text: "Are you scared of the castle?", to: "box", if: { notFlag: "cookie", notSaid: "bryn_box", all: [otherwise("bryn")] } },
  ],
  remarks: {
    hurt: ["That's a lot of red. Does it hurt? Can I see?"],
    storm: ["Wren said I was scared. I said, I know."],
    rain: ["I drank some. It's just water."],
    snow: ["I made Captain Bramble out of snow. He came and stood next to it. He said it was very smart."],
    fog: ["I'm hiding. Nobody's found me. Is it still the game?"],
    night: ["I'm not tired. My eyes are only shutting because they want to."],
    dawn: ["I woke up before Wren. Don't say. I want to keep it."],
  },
  notices: [
    { id: "goat_truth", if: { flag: "after:goat_truth" }, line: "Harl cried a bit. Then he cut up a turnip. I had some of the turnip." },
    { id: "goat_lie", if: { flag: "after:goat_lie" }, line: "Can I join the watch as well? If they're taking goats?" },
    { id: "goat_share", if: { flag: "after:goat_share" }, line: "There's always supper at Mabry's now. I go round and look sad." },
    { id: "falls1", if: { flag: "falls:1" }, line: "Are you a ghost? Can ghosts have pie?" },
    { id: "falls3", if: { flag: "falls:3" }, line: "Does it hurt, when you die? Wren wants to know. I want to know." },
    { id: "home", if: { flag: "home" }, line: "Can we come and stay at yours? We're very small." },
    { id: "party", if: { flag: "party" }, line: "Are they all yours?" },
    { id: "away", if: { flag: "away:7" }, line: "I said you'd come back. Wren owes me a carrot." },
  ],
  byes: ["I'll tell Wren you were nice.", "Bring a pie! Or anything!", "If you find a button, it's mine."],
  hails: {
    day: ["I'm not hiding! Keep walking!"],
    morning: ["Have you had your breakfast? All of it?"],
    noon: ["It's not mine. I'm minding it."],
    evening: ["I'm not tired."],
  },
};
