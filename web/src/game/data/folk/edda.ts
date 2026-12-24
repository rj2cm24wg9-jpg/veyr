/**
 * VOICE-03: Edda (`v2`). Came from the far north years ago; Hearthfen is a mild joke against it. Calm about violence,
 * unforgiving about vegetables, at war with one rabbit. Her kindness looks exactly like a threat. She and Harl are
 * neighbours. Grammatical, slightly formal, hardly a contraction.
 */
import type { Folk } from "../../systems/dialogue/folk.ts";
import { askAbout } from "./goat.ts";

export const edda: Folk = {
  id: "v2",
  first: ["You walked through my leeks this morning. I know the boot.", "I am Edda. I am not angry. This is how my face is."],
  start: [{ to: "hello" }],
  nodes: {
    hello: {
      hub: true,
      lines: [],
      pick: [
        "I am at war with a rabbit. It is not going well for one of us.",
        "In the north we had one vegetable. We took turns.",
        "This is good mud. You can make things happen in this mud.",
      ],
      choices: [
        { text: "How goes the war?", to: "war" },
        { text: "What was the north like?", to: "north" },
        { text: "Good luck with the garden.", to: null },
      ],
    },
    war: {
      lines: ["He came in the night with two others. They took the lettuces and left the parsley. That is a message."],
      choices: [
        { text: "What does it mean?", to: "war_parsley" },
        { text: "Have you tried a fence?", to: "war_fence" },
        { text: "It's a rabbit, Edda.", to: "war_name" },
      ],
    },
    war_parsley: { lines: ["It means he does not like parsley. So I have put parsley where the lettuces were. Now we will both be hungry."] },
    war_fence: { lines: ["A fence would tell him I am afraid."] },
    war_name: { lines: ["Yes. His name is Sigurd. He has earned a name."] },
    north: {
      lines: ["The first winter took the roof. The second winter brought it back. We did not ask where it had been."],
      choices: [
        { text: "Why did you leave?", to: "north_bear" },
        { text: "Do you miss it?", to: "north_dig" },
        { text: "Hearthfen must seem soft.", to: "north_soft" },
      ],
    },
    north_bear: { lines: ["There was a bear. We discussed it. I left."] },
    north_dig: { lines: ["The ground there is too hard to open. Not for seeds. Not for my brother.", "Here you can dig. So I dig."] },
    north_soft: { lines: ["Here the wolves come only at night. That is manners."] },
    goat: {
      lines: ["She ate eleven cabbages. She did not finish the twelfth. That is what I cannot forgive."],
      choices: [
        { text: "Did you try to stop her?", to: "goat_gate" },
        { text: "Where did she go?", to: "goat_way" },
        { text: "Does Harl know?", to: "goat_harl" },
      ],
      effect: { remember: ["goat_edda"] },
    },
    goat_gate: { lines: ["I stood in the gate. She looked at me. I have been looked at by a bear. I moved."] },
    goat_way: { lines: ["To the well, and then the workshop lane. She was carrying her own rope. And a leek."] },
    goat_harl: { lines: ["I took him soup, to tell him. I said, eat. That is as far as I got."] },
  },
  topics: [{ text: "Harl's lost his goat.", to: "goat", if: askAbout("edda") }],
  remarks: {
    hurt: ["That is a small hole. Put moss in it."],
    storm: ["At home a wind like this has a name. Go indoors. You have not been introduced."],
    rain: ["It is good rain. Stand in it. You look as if you need watering."],
    snow: ["That is not snow."],
    fog: ["I cannot see the rabbit. The rabbit cannot see me. We are both standing very still."],
    night: ["Go inside. It is a small dark here, but it has teeth."],
    dawn: ["Good, you are up. I have been digging since yesterday."],
  },
  news: {
    cookie: "The castle has stopped. Now I can hear the slugs.",
    bram: "The big one in the forest is down, and the deer are back. They are in my beans. I was happier before.",
    boe: "The hound at the kennels is dead. I have put out one good bone. It is correct.",
    finlay: "The Black Knight is beaten. All that iron. You could have made forty spades.",
    grave_king: "The dead king is down. He was dead before, and he kept coming up. I have had weeds like that.",
  },
  notices: [
    { id: "goat_truth", if: { flag: "after:goat_truth" }, line: "You told Harl. I have put a chair by my wall for him. He may talk. I will be weeding." },
    { id: "goat_lie", if: { flag: "after:goat_lie" }, line: "Harl told me about the watch with tears in his eyes. I said congratulations. It is the worst thing I have done here." },
    { id: "goat_share", if: { flag: "after:goat_share" }, line: "Harl eats at Mabry's now. It is very quiet on my side. I may go over and complain." },
    { id: "falls1", if: { flag: "falls:1" }, line: "You died. The first is the worst one. After that it is only cold." },
    { id: "falls3", if: { flag: "falls:3" }, line: "At home, after three deaths, they give away your chair. I have kept your chair." },
    { id: "rabbit", if: { killed: [["rabbit"], 3] }, line: "You have killed rabbits. I saw. Sit. Eat. You are family." },
    { id: "home", if: { flag: "home" }, line: "You have a bed of your own. It faces the wind. I said nothing until you had slept in it." },
    { id: "party", if: { flag: "party" }, line: "So many of you. Good. Can any of them dig?" },
    { id: "away", if: { flag: "away:7" }, line: "You were gone a long time. I did not worry. I dug. There is a pond now." },
  ],
  byes: ["Walk on the stones. Not the leeks.", "Go well. Go around.", "If you see the rabbit, you saw nothing."],
  hails: {
    day: ["Feet."],
    morning: ["The slugs have been. I know their names."],
    noon: ["Eat. You are thin for this."],
    evening: ["Shut your gate."],
  },
};
