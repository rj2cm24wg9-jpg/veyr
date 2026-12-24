/**
 * VOICE-03: Harl (`v1`). Big, gentle, hapless; owner, as he sees it, of a goat. Everybody likes him and nobody has ever got
 * to the end of a conversation with him, which is a pity, because he means something by the egg. He notices kindness
 * late and never forgets it. The goat story starts and ends here (goat.ts has the rest of the village's part in it).
 */
import type { Choice } from "../../systems/dialogue/dialogue.ts";
import type { Folk } from "../../systems/dialogue/folk.ts";

const LOOK: Choice = { text: "I'll keep an eye out for her.", to: "on" };
/** what may be talked about once it is settled, however it was */
const HOME: Choice[] = [
  { text: "How was your day, Harl?", to: "egg", if: { notSaid: "harl_egg" } },
  { text: "Tell me about Agnes.", to: "about" },
  { text: "Look after yourself, Harl.", to: null },
];

export const harl: Folk = {
  id: "v1",
  first: [
    "Have you seen a goat? Brown. Two horns. One of them's a bit wrong.",
    "She looks at you like you've let the whole family down.",
    "Sorry. Harl. I'm Harl. I should have started with that.",
  ],
  start: [
    { if: { flag: "after:goat_truth" }, to: "home_truth" },
    { if: { flag: "after:goat_lie" }, to: "home_lie" },
    { if: { flag: "after:goat_share" }, to: "home_share" },
    { if: { said: "goat_truth" }, to: "told_truth" },
    { if: { said: "goat_lie" }, to: "told_lie" },
    { if: { said: "goat_share" }, to: "told_share" },
    { if: { said: "goat_on" }, to: "wait" },
    { to: "ask" },
  ],
  nodes: {
    ask: {
      lines: ["It's my goat, Agnes. Four days, now. And her rope's gone with her. Not chewed. Untied."],
      choices: [
        LOOK,
        { text: "Untied? Who by?", to: "untied" },
        { text: "Have you tried calling her?", to: "call" },
        { text: "I'm no good with goats.", to: null },
      ],
    },
    untied: {
      lines: ["That's what I said to Penn. He said it was a mystery. He couldn't look at me."],
      choices: [LOOK, { text: "I'd best be going.", to: null }],
    },
    call: {
      lines: ["Every night, from the step. She used to sigh, so I'd know she was listening."],
      choices: [LOOK, { text: "I'd best be going.", to: null }],
    },
    on: {
      lines: ["Would you? That's good of you. I'll tell her you were asking. When she's back."],
      effect: { remember: ["goat_on"], note: "Harl's goat: ask around Hearthfen about Agnes" },
    },
    wait: {
      hub: true,
      lines: [],
      pick: [
        "Any word of Agnes? No. No, you'd have said.",
        "I've left the gate open for her. And the door. And the other door.",
        "I've been telling her blanket about my day. It's not the same. It doesn't sigh.",
      ],
      choices: [
        { text: "I've found Agnes.", to: "found", if: { said: "goat_found" } },
        { text: "Tell me about her.", to: "about" },
        { text: "I really do have to go.", to: "go" },
        { text: "Goodbye, Harl.", to: null },
      ],
    },
    about: {
      lines: [
        "I won her at Harrenvale fair, before the road shut. I was only after the hat. She was wearing the hat.",
        "She'd eaten it by the bridge. Then she looked at me as if I'd done it.",
      ],
      choices: [
        { text: "Did you talk to her much?", to: "about_talk" },
        { text: "Was she happy, do you think?", to: "about_happy", if: { notSaid: "goat_done" } },
        { text: "She sounds like a handful.", to: "about_will" },
      ],
    },
    about_talk: { lines: ["Oh, all the time. My whole day, start to finish. She'd shut her eyes, to hear better."] },
    about_happy: { lines: ["She never said. I suppose I did most of the... No. She never said."] },
    about_will: { lines: ["She ate a man's will, once. Both his sons came round to thank her."] },
    go: {
      lines: ["Aye, aye, you get on. Did I tell you about the egg, though?"],
      choices: [
        { text: "What egg?", to: "egg", if: { notSaid: "harl_egg" } },
        { text: "You did. It was a good egg.", to: "egg_told", if: { said: "harl_egg" } },
        { text: "Goodbye, Harl.", to: null },
      ],
    },
    egg: {
      lines: ["So. I'd an egg. This is the Tuesday."],
      choices: [
        { text: "Go on.", to: "egg_two" },
        { text: "Harl, I have to go.", to: "egg_place" },
      ],
    },
    egg_two: {
      lines: ["Well, I say an egg. It was two eggs. But I'd only meant to have the one."],
      choices: [
        { text: "Who was the other one for?", to: "egg_hers" },
        { text: "That's a grand story, Harl.", to: "egg_place" },
      ],
    },
    egg_place: { lines: ["No, no, you go. I'll keep your place."] },
    egg_hers: {
      lines: ["Well, that's it. She always has the second egg. I'd set it out before I thought."],
      choices: [{ text: "What did you do?", to: "egg_end" }],
    },
    egg_end: {
      lines: ["So I ate it. And it was fine. It was a perfectly good egg.", "That's the story."],
      choices: [
        { text: "I'm glad you told me.", to: "egg_glad" },
        { text: "I'll find her, Harl.", to: "egg_find", if: { notSaid: "goat_found" } },
      ],
      effect: { remember: ["harl_egg"] },
    },
    egg_glad: { lines: ["Nobody's ever got to the end of that one. Thank you."] },
    egg_find: { lines: ["Aye. There's an egg in it for you."] },
    egg_told: { lines: ["It was. It was a good egg."] },
    found: {
      lines: ["You've found her? Is she hurt? Is she asking for me?"],
      choices: [
        { text: "She's moved in with Mabry.", to: "truth" },
        { text: "She's joined the watch at Harrenvale.", to: "lie", if: { flag: "gate" } },
        { text: "She's joined the watch at Harrenvale.", to: "lie_shut", if: { notFlag: "gate" } },
        { text: "Go to Mabry's for your supper.", to: "share" },
        { text: "Give me a moment, Harl.", to: "found_wait" },
      ],
    },
    found_wait: { lines: ["Aye. Aye, take your time. Is that it?"] },
    truth: {
      lines: ["Moved in.", "And she took her rope?"],
      choices: [{ text: "She took her rope.", to: "truth_end" }],
    },
    truth_end: {
      lines: [
        "Then she means it.",
        "I do go on a bit. My mother used to say. You're meant to leave gaps.",
        "I might go by, now and then, with a turnip. I'd not say anything. I'd just have the turnip.",
      ],
      effect: { remember: ["goat_done", "goat_truth"], note: "Harl knows. Agnes lives at Mabry's now" },
    },
    lie: {
      lines: ["The watch. Agnes.", "The watch at Harrenvale?"],
      choices: [{ text: "They sent for her specially.", to: "lie_hat" }],
    },
    lie_shut: {
      lines: ["The watch. Agnes.", "With the gate shut?"],
      choices: [{ text: "They sent for her specially.", to: "lie_hat" }],
    },
    lie_hat: {
      lines: ["I always said she'd a commanding way with her.", "Has she a hat?"],
      choices: [
        { text: "She has a hat.", to: "lie_has" },
        { text: "She ate the hat.", to: "lie_ate" },
      ],
    },
    lie_has: {
      lines: ["She always wanted another hat. I'll have to tell everybody."],
      effect: { remember: ["goat_done", "goat_lie"], note: "Harl believes Agnes has joined the watch" },
    },
    lie_ate: {
      lines: ["Then it's really her. I'll have to tell everybody."],
      effect: { remember: ["goat_done", "goat_lie"], note: "Harl believes Agnes has joined the watch" },
    },
    share: {
      lines: ["Mabry's? I've never been asked to Mabry's."],
      choices: [{ text: "You're being asked now.", to: "share_bring" }],
    },
    share_bring: {
      lines: ["What do I bring? Do I bring something? I've a turnip.", "Is Mabry a talker, at all?"],
      choices: [
        { text: "You'll be a match.", to: "share_shirt" },
        { text: "Just leave gaps, Harl.", to: "share_gaps" },
      ],
    },
    share_shirt: {
      lines: ["Right. Right. I'll put the good shirt on."],
      effect: { remember: ["goat_done", "goat_share"], note: "Harl has gone to Mabry's for his supper" },
    },
    share_gaps: {
      lines: ["Gaps. Right. How long is a gap?"],
      effect: { remember: ["goat_done", "goat_share"], note: "Harl has gone to Mabry's for his supper" },
    },
    told_truth: { hub: true, lines: ["I'm choosing a turnip. Not the biggest. I'd not want to look desperate."], choices: HOME },
    told_lie: { hub: true, lines: ["I've told nine people already. One of them was a post."], choices: HOME },
    told_share: { hub: true, lines: ["I'm not sitting down. It's the good shirt. Is it supper time yet?"], choices: HOME },
    home_truth: {
      hub: true,
      lines: [],
      pick: [
        "I stood at Mabry's gate with a turnip. Agnes came out. She took it. It was nice.",
        "I'm leaving gaps, now. That was one.",
        "It's very quiet in the house. I've started listening to it. There's a drip.",
      ],
      choices: HOME,
    },
    home_lie: {
      hub: true,
      lines: [],
      pick: [
        "She'll have made sergeant by now. She used to send me to my bed.",
        "No letter yet. Well. She'd need somebody to hold the pen.",
        "I told Captain Bramble he should write to her. He went a funny colour.",
      ],
      choices: HOME,
    },
    home_share: {
      hub: true,
      lines: [],
      pick: [
        "Mabry told me a story last night and stopped just as the door opened. I've not slept.",
        "Agnes is asleep before I've my boots off. That's how you know she's happy.",
        "I talk, and Mabry talks, and neither of us hears a word of it. It's lovely.",
      ],
      choices: HOME,
    },
  },
  remarks: {
    hurt: ["You're bleeding. Sit down here. I'll tell you about my foot till it stops."],
    storm: ["Is that thunder? Agnes hates thunder. She'd pretend she didn't."],
    rain: ["It's wet. I've stood here so long I've a dry patch under me. Look. That's me."],
    snow: ["Somebody's cleared my path. Very straight edges. I think I'm in trouble with Edda."],
    fog: ["I said good morning to a post. I'll be honest, it went well."],
    night: ["I should be in. You should be in. It's just the house is awful quiet."],
    dawn: ["I've been up a while. I'll tell you why. It's not short."],
  },
  news: {
    cookie: "The castle's stopped. I slept the whole night. I dreamed about soup. I'd like to go back.",
    bram: "The Warden's down, they say. There's a wind off the forest now, and it's only wind.",
    boe: "That hound's finished, they say, at the kennels. I've put the poker back by the fire. It had been in the bed.",
    finlay: "The Black Knight's beaten. My gran used him to make me eat my greens. Forty years. For nothing.",
    grave_king: "The dead king's dead. Properly, this time. I'd to have it explained to me twice.",
  },
  notices: [
    { id: "falls1", if: { flag: "falls:1" }, line: "They told me you were dead. I said no, you'd have mentioned it." },
    { id: "falls3", if: { flag: "falls:3" }, line: "I keep ironing my good shirt for you. I'm not complaining. It needed it." },
    { id: "home", if: { flag: "home" }, line: "You've built a place. Is it quiet? They start quiet." },
    { id: "party", if: { flag: "party" }, line: "You've got pals. That's the way. Do any of them like eggs?" },
    { id: "away", if: { flag: "away:7" }, line: "You're back. Good. Where had I got to?" },
  ],
  byes: ["I'll tell you the rest tomorrow.", "Oh, and another thing. No. It's gone.", "Mind the mud. It's deeper than it looks. I'll show you my boot."],
  hails: {
    day: ["Have you a minute? It's only an hour."],
    morning: ["You'll never guess what I dreamed. I'll tell you."],
    noon: ["I've had my dinner. I'll tell you about it."],
    evening: ["There you are. Sit down. No?"],
  },
};
