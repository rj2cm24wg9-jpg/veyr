/**
 * VOICE-03: Mara, smith. Proud of her work, rude about everybody else's, ruder about her own bad days. Keeps The Shelf.
 * She never says thank you, and shows she likes you by insulting your kit with real expertise. Her conversation is in
 * data/dialogues.ts; these are the things she can be asked besides.
 */
import type { Folk } from "../../systems/dialogue/folk.ts";
import { askAbout, otherwise } from "./goat.ts";

export const mara: Folk = {
  id: "mara",
  first: [
    "Show me your hands. Aye. Never held a hammer in your life.",
    "Mara. If it's iron, I'll fix it. If it's feelings, try Penn.",
  ],
  nodes: {
    shelf: {
      lines: ["That's The Shelf. Things folk have brought me back broken, and who did it.", "Nine of those are Bramble."],
      choices: [
        { text: "How do you break nine spears?", to: "shelf_nine" },
        { text: "Which is the worst?", to: "shelf_worst" },
        { text: "Is anything of yours up there?", to: "shelf_hers" },
        { text: "I'll try to stay off it.", to: "shelf_space" },
      ],
      effect: { remember: ["mara_shelf"] },
    },
    shelf_nine: { lines: ["Leaning. He leans on them. I've told him it's a weapon, not a husband."] },
    shelf_worst: { lines: ["The one like a question mark. Some fella swore it was a troll. Then he came back and ordered a gate."] },
    shelf_hers: { lines: ["Top left. The wee hinge. I was eight. My mother never said a word. She just put up a shelf."] },
    shelf_space: { lines: ["See that you do. There's a space. I'm not saying anything. I'm just saying there's a space."] },
    pretty: { lines: ["Once. A door knocker. Lovely thing, it was. Folk kept using it."], effect: { remember: ["mara_pretty"] } },
    goat: {
      lines: ["That goat stood in my doorway an hour and watched me work. Never blinked.", "And it was only nails. If I'd known, I'd have done a sword."],
      choices: [
        { text: "Were they good nails?", to: "goat_nails" },
        { text: "Where did she go?", to: "goat_way" },
        { text: "Have you told Harl?", to: "goat_harl" },
      ],
      effect: { remember: ["goat_mara"] },
    },
    goat_nails: { lines: ["They were fine nails. I did them again."] },
    goat_way: { lines: ["Off up the lane, with her own rope in her mouth. Like she'd an appointment."] },
    goat_harl: { lines: ["He came in to ask had I seen her, and told me about an egg. An hour, that egg. I never got a word in."] },
  },
  topics: [
    { text: "Have you seen Harl's goat?", to: "goat", if: askAbout("mara") },
    { text: "What's on that shelf?", to: "shelf", if: { notSaid: "mara_shelf", all: [otherwise("mara")] } },
    { text: "Do you ever make anything pretty?", to: "pretty", if: { said: "mara_shelf", notSaid: "mara_pretty", all: [otherwise("mara")] } },
  ],
  remarks: {
    hurt: ["You're leaking. Sit there. Not on the anvil."],
    storm: ["Thirty years I've been hitting iron. That still does it better."],
    rain: ["Rain. Everything I own is rusting, and I can hear it."],
    snow: ["Snow. The one time of year folk want to stand next to me."],
    fog: ["Shout before you come up behind me in this. I've a hammer."],
    night: ["I'm away in. Whatever it is, it'll still be bent in the morning."],
    dawn: ["You're early. The fire's not up, and neither am I."],
  },
  notices: [
    { id: "goat_truth", if: { flag: "after:goat_truth" }, line: "Harl was in. Stood there and never said a word. I ended up telling him about an egg." },
    { id: "goat_lie", if: { flag: "after:goat_lie" }, line: "Harl wanted a helmet for her, with holes for the horns. So I made it. One's squint. That's the goat, not me." },
    { id: "goat_share", if: { flag: "after:goat_share" }, line: "I heard a noise at Mabry's last night, and went over with the hammer. It was laughing. Just laughing." },
    { id: "falls1", if: { flag: "falls:1" }, line: "Heard you died. Did the blade hold?" },
    { id: "falls3", if: { flag: "falls:3" }, line: "Dead again. It's not the sword. I've checked the sword." },
    { id: "unarmed", if: { flag: "unarmed", level: 3 }, line: "Empty hands. Right. What did you bend, and where is it?" },
    { id: "stone", if: { flag: "stone", level: 4 }, line: "Is that flint? At your age?" },
    { id: "bare", if: { flag: "bare", level: 5 }, line: "No armour. I've put more iron round a bucket." },
    { id: "goblin", if: { killed: [["goblin", "redcap"], 5] }, line: "There's goblin in your crossguard. Get that out before it sets. It's worse than porridge." },
    { id: "home", if: { flag: "home" }, line: "I hear you've made yourself a bed. Not a nail in it. It shows." },
    { id: "party", if: { flag: "party" }, line: "There's more of you now. Do they break things as well?" },
    { id: "away", if: { flag: "away:7" }, line: "You've been a while. I'd sharpened a thing for you. Then I'd to sharpen it again." },
  ],
  byes: ["Point it away from yourself.", "Bring it back straight.", "If it bends, we never met."],
  hails: {
    day: ["Is that rust? No. Don't tell me."],
    morning: ["Morning. What did you break?"],
    noon: ["I'm eating. It'll still be broken after."],
    evening: ["Get your shutters closed."],
  },
};
