/**
 * VOICE-03: Old Mabry (`v3`). Wicked, warm, delighted by other people's business; was present at everything. The age
 * varies, the stories stop just before the good bit, and Penn's ladder has been in use, for having, these forty years.
 * All three for the same reason: so that somebody will come back. No line says whether Mabry is a man or a woman.
 */
import type { Choice } from "../../systems/dialogue/dialogue.ts";
import type { Folk } from "../../systems/dialogue/folk.ts";
import { evidence } from "./goat.ts";

const ASKS: Choice[] = [
  { text: "Tell me a story.", to: "story" },
  { text: "Do you and Penn get on?", to: "ladder" },
  { text: "Take care, Mabry.", to: null },
];

export const mabry: Folk = {
  id: "v3",
  first: ["Sit down, pet, before you fall down. I'm ninety-four.", "A hundred and two, if you're carrying something heavy."],
  start: [
    { if: { flag: "after:goat_truth" }, to: "home_truth" },
    { if: { flag: "after:goat_lie" }, to: "home_lie" },
    { if: { flag: "after:goat_share" }, to: "home_share" },
    { if: { said: "goat_done" }, to: "told" },
    { to: "hello" },
  ],
  nodes: {
    hello: {
      hub: true,
      lines: [],
      pick: [
        "I was there when they lit the first hearth. They'd to borrow the stone off me.",
        "I'm eighty-one, pet. In the mornings.",
        "See Penn, over there? Forty years he's wanted his ladder back. It's keeping him alive.",
      ],
      choices: ASKS,
    },
    story: {
      lines: [],
      pick: [
        "So the miller says, those are not my trousers. And the door opens. Is that the time?",
        "There were three of us on that horse. One of us was the horse. No. You're too young.",
        "So the bailiff's up a tree in his stockings, and who has the only ladder? I'll need to rest my voice.",
      ],
      choices: [
        { text: "And then?", to: "story_then" },
        { text: "You can't stop there.", to: "story_stop" },
        { text: "I'll come back for the end.", to: "story_back" },
      ],
    },
    story_then: { lines: [], pick: ["And then we were all a good deal older.", "And then it was breakfast, pet."] },
    story_stop: { lines: ["I'm ninety-four. I can stop anywhere."] },
    story_back: { lines: ["That's the idea, pet."] },
    ladder: {
      lines: ["Penn? I've had his ladder these forty years. I'm using it."],
      choices: [
        { text: "For what?", to: "ladder_having" },
        { text: "It's a fine ladder.", to: null },
      ],
    },
    ladder_having: {
      lines: ["For having."],
      choices: [
        { text: "Why not give it back?", to: "ladder_back" },
        { text: "Fair enough.", to: null },
      ],
    },
    ladder_back: { lines: ["And then what would he come round about?"], effect: { remember: ["mabry_ladder"] } },
    deny: {
      lines: ["A goat? No. No goats here. What's a goat?"],
      choices: [
        { text: "Your door just bleated.", to: "stomach" },
        { text: "Everybody knows, Mabry.", to: "found", if: evidence },
        { text: "If you hear anything, then.", to: null },
      ],
    },
    stomach: {
      lines: ["That's my stomach, pet."],
      choices: [
        { text: "It's behind the door.", to: "about" },
        { text: "Everybody knows, Mabry.", to: "found", if: evidence },
        { text: "I'll let you eat, then.", to: null },
      ],
    },
    about: {
      lines: ["I'm a hundred and two. Things move about."],
      choices: [
        { text: "She was seen. With her rope.", to: "found", if: evidence },
        { text: "I'm sure they do.", to: null },
      ],
    },
    found: {
      lines: [
        "Shut the door, then. Not with her in the draught.",
        "She knocked. With her head. The rope in her mouth, as if she'd her bags packed.",
      ],
      choices: [
        { text: "Why haven't you told Harl?", to: "found_why" },
        { text: "What's wrong with Harl's?", to: "found_wrong" },
        { text: "I'll have to tell him.", to: "found_tell" },
        { text: "Your secret's safe.", to: "found_safe" },
      ],
      effect: { remember: ["goat_found"], note: "Agnes is living at Mabry's. Harl is still waiting to hear" },
    },
    found_why: {
      lines: ["Folk come to me for a story, or about a ladder. She just came in and sat down.", "I was going to tell him. Then it was Tuesday."],
    },
    found_wrong: { lines: ["He tells her his whole day, pet. All of it. I say good morning, and she looks at me as if I'm music."] },
    found_tell: { lines: ["Aye. I know. Tell him she likes her ears done. Behind, not on top. He does on top."] },
    found_safe: { lines: ["It isn't, pet. She's eating the curtains, and you can see it from the road."] },
    told: { hub: true, lines: ["You've seen Harl, then. Don't tell me how he took it. No. Tell me."], choices: ASKS },
    home_truth: {
      hub: true,
      lines: [],
      pick: [
        "He stood at my gate with a turnip and never said a word. Twenty minutes. I'd no idea he could.",
        "She watches the lane for him. Don't tell him that. No. Tell him.",
      ],
      choices: ASKS,
    },
    home_lie: {
      hub: true,
      lines: [],
      pick: [
        "Harl read me the letter he's writing her. She was under the table. She ate the second page.",
        "If Harl comes by, the one in the shawl is my cousin.",
      ],
      choices: ASKS,
    },
    home_share: {
      hub: true,
      lines: [],
      pick: [
        "Harl's been round five nights to hear who was at that door. I've put in another door.",
        "He never stops and I never finish. I've not laughed so much since I was sixty. Either time.",
      ],
      choices: ASKS,
    },
  },
  topics: [{ text: "Harl's lost his goat.", to: "deny", if: { said: "goat_on", notSaid: "goat_found" } }],
  remarks: {
    hurt: ["You're bleeding, pet. Sit down, I darned a man once. That bit outlived him."],
    storm: ["Call that thunder? I've been snored at worse than that."],
    rain: ["My knees said rain. My hip said sun. You see what I live with."],
    snow: ["The first snow I ever saw was deeper than this. I was shorter, mind."],
    fog: ["You can't see who's visiting who. It's ruined my morning."],
    night: ["Away to your bed, pet. Nothing good ever happened after dark. Well. Twice."],
    dawn: ["I don't sleep, pet. At my age you just close for a bit."],
  },
  news: {
    cookie: "The castle's stopped. I danced, pet. Nobody saw. You'll have to take my word for it.",
    bram: "They've felled the Warden, up in the forest. I'll say this for him. He stood up straight.",
    boe: "That hound's gone quiet, up at the kennels. All these years I've slept with one ear open. What do I do with it now?",
    finlay: "The Black Knight's beaten. I danced with him once. Or his horse. It was dark.",
    grave_king: "The old king's down for good, they say. He owed my grandmother a goose.",
  },
  notices: [
    { id: "falls1", if: { flag: "falls:1" }, line: "You went and died, and nobody thought to tell me. I'd to hear it from a bee." },
    { id: "falls3", if: { flag: "falls:3" }, line: "Dead again, pet? I've only managed it twice." },
    { id: "level", if: { level: 6 }, line: "You've shoulders, now. You'd none of those when you came." },
    { id: "home", if: { flag: "home" }, line: "You've a place of your own. Have me round. I'll stay till I'm carried out." },
    { id: "party", if: { flag: "party" }, line: "Look at you all. Which of you is spoken for? I'm only asking. I'm eighty-one." },
    { id: "away", if: { flag: "away:7" }, line: "I thought you'd died, pet. Then I thought, no. Somebody would have enjoyed telling me." },
  ],
  byes: ["Come back. I've not told you about the trousers.", "Shut the gate, pet. There's a draught at my age.", "I'll be here. Unless I'm not. Come anyway."],
  hails: {
    day: ["Come here till I get a look at you."],
    morning: ["Still alive. The pair of us."],
    noon: ["Bring a chair. And a pie."],
    evening: ["Who was that you were talking to?"],
  },
};
