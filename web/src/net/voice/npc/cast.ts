/**
 * Who sounds like whom, and which recording says a line. Three-free and free of game data, so the game loads
 * only this at play time; the full line plan (manifest.ts) is for generation and tests.
 *
 * Every voice is one of ElevenLabs' own premade voices. No cloned voice and no real person's voice is used.
 */
export const voices = {
  Bella: "hpp4J3VqNfWAUOO0d1Us",
  Roger: "CwhRBWXzGAHq8TQ4Fs17",
  Sarah: "EXAVITQu4vr4xnSDxMaL",
  Laura: "FGY2WhTYpPnrIDTdsKH5",
  Charlie: "IKne3meq5aSn9XLyUdCD",
  George: "JBFqnCBsd6RMkjVDRZzb",
  Callum: "N2lVS1w4EtoT3dr4eOWO",
  River: "SAz9YHcvj6GT2YYXdXww",
  Harry: "SOYHLrjzK2X1ezoPC6cr",
  Alice: "Xb7hH8MSUJpSbSDYk0k2",
  Matilda: "XrExE9yKIg1WjnnlVkGX",
  Jessica: "cgSgspJ2msm6clMCkdW9",
  Eric: "cjVigY5qzO86Huf0OWal",
  Chris: "iP95p4xoKVk53GoZ742B",
  Brian: "nPczCjzI2devNBz1zQrb",
  Daniel: "onwK4e9ZLuTAKqWW03F9",
  Lily: "pFZP5JQG7iQjIQuC4Bku",
  Adam: "pNInz6obpgDQGcFmaJgB",
  Bill: "pqHfZKP75CvOlQylNhV4",
  Will: "bIHbv24MWmeRgasZH58o",
} as const;
export type Voice = keyof typeof voices;

/** The named people. */
export const cast: Readonly<Record<string, Voice>> = {
  tanic: "George", mara: "Alice", penn: "Bill", bramble: "Daniel", sera: "Lily",
  corrin: "Charlie", child1: "River", child2: "Jessica", v1: "George", v2: "Sarah",
  v3: "Roger", miners_wife: "Matilda", hale: "Adam", guard1: "Callum", guard2: "Harry",
  voss: "Brian", elspeth: "Laura", holt: "Eric", brannoc: "Adam", wenna: "Bella",
  odo: "Roger", maree: "Lily", aldo: "George", watch1: "Chris", watch2: "Callum",
  watch3: "Harry", watch4: "Alice", hob: "Charlie", nell: "Sarah", ivo: "Daniel",
  ros: "Matilda", kit: "River", phem: "Alice", liss: "Laura", tam: "Chris",
  wenda: "Lily", gorse: "Bill", nell_abb: "Sarah", bran: "Eric", merren: "Matilda",
  caldus: "Brian",
};

/** Hearthfen's background villagers (play/village-life.ts), who share most of their small talk. */
export const crowdCast: Readonly<Record<string, Voice>> = {
  "stall-sweeper": "Matilda", "gossip-a": "Will", "gossip-b": "Laura", "well-carrier": "Bella",
  "south-bed": "Chris", "road-walker": "Will", "west-bed": "Chris", "bell-a": "Bill",
  "bell-b": "Chris", "smithy-sweeper": "Will", "east-bed": "Matilda", "lane-carrier": "Laura",
  "north-walker": "Chris", "bench-a": "Bella", "bench-b": "Bill", "gate-sweeper": "Will",
};

/** People met on the road (data/encounters.ts). The cart and the messenger are letters, not speakers. */
export const roadCast: Readonly<Record<string, Voice>> = {
  e_traveller: "Eric", e_toll: "Callum", e_pedlar: "Charlie", e_pilgrim: "Daniel",
};

/** Boss lines reach the game as text alone, also from other players, so the line itself names the voice. */
export const bossLines: Readonly<Record<string, Voice>> = {
  "You cut the old wood. Now the old wood cuts back.": "Adam",
  "You're late.": "Callum",
  "Smell my fingers.": "Callum",
  "Kneel. Everyone does, in the end.": "Brian",
  "You want fries with that?": "Harry",
  "Order up!": "Harry",
  "Eighteen on the board. Nineteen tins. Send the cage down.": "Bill",
  "That one was for the dog. He used to bring the last man out.": "Bill",
};

const own = <T>(table: Readonly<Record<string, T>>, key: string): T | null => (Object.hasOwn(table, key) ? table[key] : null);

/** The voice of whoever `id` is: a named person, "crowd:<job>" as the name plates call them, or someone met on the road. */
export function voiceOf(id: string): Voice | null {
  return id.startsWith("crowd:") ? own(crowdCast, id.slice(6)) : own(cast, id) ?? own(roadCast, id);
}
export const bossVoice = (line: string): Voice | null => own(bossLines, line);

/**
 * The part of a shown line its speaker says aloud; "" for a line that only tells what happens. Meetings on the
 * road are told as prose, so there only the quoted speech is spoken.
 */
export function spoken(id: string, line: string): string {
  if (/^(You hand over |Tanic presses )/.test(line)) return "";
  if (!Object.hasOwn(roadCast, id)) return line.trim();
  const said = [...line.matchAll(/"([^"]+)"/g)].map((m) => m[1].trim());
  // "Bandage," he manages. "I have coin" are two sentences once the narration is gone
  return said.map((s, i) => (s.endsWith(",") && (i === said.length - 1 || /^[A-Z]/.test(said[i + 1])) ? s.slice(0, -1) + "." : s)).join(" ");
}

/** The file name of one voice saying one thing: the same words in the same voice are one recording. */
export function clipKey(voice: Voice, words: string): string {
  let h = 2166136261;
  const s = voice + "|" + words;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36).padStart(7, "0");
}
