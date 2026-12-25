/**
 * What Hearthfen's background villagers say to you and to each other (play/crowd.ts). Plain words: no quest or story
 * news. Every line here is recorded for each of their voices: a changed or new line needs a new recording
 * (net/voice/npc/README.md), and `npm test` says which.
 */
import { DOUSE_LINES, EVENING_LINES, LAMP_LINES, MORNING_LINES } from "./village-dusk.ts";
import { NOON_LINES, REPLY_LINES, SIT_LINES } from "./village-noon.ts";

/** to whoever comes by as they stand at their door, and over the shoulder as they go in */
export const DOORSTEP_LINES = ["That's me home. Good evening.", "Good to be off my feet.", "Lanterns look well tonight.", "Get yourself somewhere warm.", "Quiet evening. I like them quiet."];
export const NIGHT_LINES = ["Good night.", "Good night to you.", "Sleep well.", "That's me. Good night."];
/** leaving the step for work */
export const OFF_LINES = ["Well. Work won't do itself.", "Best make a start.", "I'll be off, then. Mind how you go.", "Right. To it."];
/** called across to whoever is working nearby, and back */
export const CALL_LINES = ["How goes it?", "Warm work, this.", "All well?", "Nearly done?"];
export const ANSWER_LINES = ["Getting there.", "Can't complain.", "Slow but sure.", "Ask me at supper."];
/** two people passing stop for a word */
export const MEET_LINES = ["Busy day?", "Off again?", "How are you keeping?"];
/** as they put their work down for the midday meal, and as they get up from it */
export const DOWN_LINES = ["That's midday.", "That'll keep.", "Time to eat, I'd say."];
export const BACK_LINES = ["Back to it, then.", "That was good broth.", "No rest for some."];
/** the end of the day: as they put their work down or meet on the way home, and what comes back */
export const PART_LINES = ["That's me done.", "Enough for one day.", "Lamps are coming on. Home.", "Leave it for the morning."];
export const TILL_LINES = ["Till morning, then.", "Good night to you.", "Mind how you go.", "Sleep well."];

/** Everything any of them may say, by moment. */
export const SMALL_TALK = {
  doorstep: DOORSTEP_LINES, night: NIGHT_LINES, off: OFF_LINES, call: CALL_LINES, answer: ANSWER_LINES, meet: MEET_LINES,
  down: DOWN_LINES, back: BACK_LINES, part: PART_LINES, till: TILL_LINES, morning: MORNING_LINES, douse: DOUSE_LINES,
  noon: NOON_LINES, sit: SIT_LINES, reply: REPLY_LINES, evening: EVENING_LINES, lamp: LAMP_LINES,
};

/** What Corrin calls out as a notice, not in the talk box. */
export const CORRIN_SAYS = { thanks: "Every one! You’ve saved my morning.", soldOut: "Sold out. There’s more at dawn." };
