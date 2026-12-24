/**
 * VOICE-03: Sera, hunter. She is the one who really keeps the village alive, and she lets Bramble think it is him. She
 * buries what the woods leave. Hates small talk and is bad at it. Notices everything, and mentions it. Her conversation
 * is in data/dialogues.ts; these are the things she can be asked besides.
 */
import type { Folk } from "../../systems/dialogue/folk.ts";
import { askAbout, otherwise } from "./goat.ts";

export const sera: Folk = {
  id: "sera",
  first: ["You walk on your heels. I heard you from the stream. So did everything else."],
  nodes: {
    small: {
      lines: ["Keeping what?", "I'm told I should ask you something back. How are your knees?"],
      choices: [
        { text: "Grand, thank you.", to: "small_grand" },
        { text: "The left one clicks.", to: "small_clicks" },
        { text: "Who told you that?", to: "small_who" },
        { text: "Fine. How are yours?", to: "small_yours" },
      ],
      effect: { remember: ["sera_small"] },
    },
    small_grand: { lines: ["Good. We never have to do that again."] },
    small_clicks: { lines: ["I know. I heard it from the stream."] },
    small_who: { lines: ["Corrin. He offered to practise with me. I told him I'd snares to see to."] },
    small_yours: { lines: ["No. Corrin said it was only the one question."] },
    captain: {
      lines: ["I've cut him out of my snares three times. Same snare."],
      choices: [
        { text: "Was he hurt?", to: "captain_hurt" },
        { text: "So he's no use, then.", to: "captain_use" },
        { text: "Does he know it's you we rely on?", to: "captain_real" },
      ],
      effect: { remember: ["sera_captain"] },
    },
    captain_hurt: { lines: ["No. And I didn't laugh till I was home."] },
    captain_use: { lines: ["He's frightened every night, and every night he's out there. You find me another one."] },
    captain_real: { lines: ["He's the captain. You'll leave it at that."] },
    finds: {
      lines: ["Boots, mostly. Folk look after their boots.", "I clean them and leave them by the gate. In case somebody knows them."],
      choices: [
        { text: "Does anybody?", to: "finds_once" },
        { text: "That's kind of you.", to: "finds_kind" },
      ],
      effect: { remember: ["sera_finds"] },
    },
    finds_once: { lines: ["Once. I'd sooner they hadn't."] },
    finds_kind: { lines: ["It's boots."] },
    goat: {
      lines: ["I tracked her. Habit. Past the well she'd stopped, and she was waiting for me.", "I've followed wolves. I've followed a bear. Nothing's ever waited."],
      choices: [
        { text: "What did you do?", to: "goat_did" },
        { text: "Where did her tracks go?", to: "goat_way" },
        { text: "Will you tell Harl?", to: "goat_harl" },
      ],
      effect: { remember: ["goat_sera"] },
    },
    goat_did: { lines: ["Said sorry. Gave her a longer start."] },
    goat_way: { lines: ["The workshop lane. A door. I don't follow things through doors."] },
    goat_harl: { lines: ["I tell people when something's dead. I don't know how you say the other thing."] },
  },
  topics: [
    { text: "Harl's goat. Did you track her?", to: "goat", if: askAbout("sera") },
    { text: "How are you keeping, Sera?", to: "small", if: { notSaid: "sera_small", all: [otherwise("sera")] } },
    { text: "Is Captain Bramble any good?", to: "captain", if: { said: "sera_small", notSaid: "sera_captain", all: [otherwise("sera")] } },
    { text: "What do you find out there?", to: "finds", if: { said: "sera_captain", notSaid: "sera_finds", all: [otherwise("sera")] } },
  ],
  remarks: {
    hurt: ["You're leaving a trail. A red one. Bind that before something reads it."],
    storm: ["Everything with any sense is under something. Go and be under something."],
    rain: ["Rain takes the tracks out. Mine, theirs, yours. Keep to the road."],
    snow: ["Snow. I can follow the Captain's whole round. It stops at my snare."],
    fog: ["You can't see it. It can still smell you. Keep the wind in your face."],
    night: ["The wolves are up. Walk soft, or don't walk."],
    dawn: ["Best hour there is. Nobody talks in it."],
  },
  notices: [
    { id: "goat_truth", if: { flag: "after:goat_truth" }, line: "Harl asked how you catch a thing that won't be caught. I said sit still and say nothing. He's trying." },
    { id: "goat_lie", if: { flag: "after:goat_lie" }, line: "Harl asked me for news of her from Harrenvale. I'm no liar. I panicked. I said she'd been promoted." },
    { id: "goat_share", if: { flag: "after:goat_share" }, line: "Harl walked out to me with soup from Mabry's. It was hot when he started talking." },
    { id: "falls1", if: { flag: "falls:1" }, line: "I came out to look for you. I'd brought the spade. No offence." },
    { id: "falls3", if: { flag: "falls:3" }, line: "I've stopped filling it in. Your hole. It was hard on my back." },
    { id: "spider", if: { killed: [["spider"], 3] }, line: "Don't move. There's web on your shoulder. It's empty. Go on." },
    { id: "level", if: { level: 6 }, line: "You're on your toes, now. I didn't hear you till the gate." },
    { id: "home", if: { flag: "home" }, line: "I've seen where you sleep. Don't hang meat on that side." },
    { id: "party", if: { flag: "party" }, line: "You and your friends. I heard you from the glade. It was like being hunted by a wedding." },
    { id: "away", if: { flag: "away:7" }, line: "You've been gone. There was grass in your tracks." },
  ],
  byes: ["Toes. Not heels.", "If it goes quiet, stop.", "Come back with both boots."],
  hails: {
    day: ["Heard you coming. Twice."],
    morning: ["Quiet. Something's drinking."],
    noon: ["Eat something. You rattle."],
    evening: ["Inside by dark. I mean it."],
  },
};
