/**
 * VOICE-01: sounds that say something the eye may miss, in words, for a player who reads the game instead of hearing it
 * ("Everyone and sounds" in Settings). The engine names the sound (`tells` in game/engine/audio.ts); this is what is read,
 * and how many seconds of quiet come before the same sound is news again: one that goes on is told once.
 */
export const SOUNDS = {
  growl: ["A growl, close by", 10],
  howl: ["A howl, close by", 10],
  roar: ["A roar, close by", 10],
  shriek: ["A shriek, close by", 10],
  screech: ["A thin screech, close by", 10],
  chitter: ["Something chitters, close by", 10],
  gurgle: ["A wet gurgle, close by", 10],
  wail: ["A wail, close by", 10],
  draw: ["A bowstring, drawn back", 3],
  bell: ["The village bell", 6],
  box: ["A music box, playing", 40],
  thunder: ["Thunder", 20],
  owl: ["An owl, far off", 90],
  wolf: ["A wolf, far off", 90],
  crow: ["Crows, far off", 90],
} as const satisfies Record<string, readonly [string, number]>;

export type Telling = keyof typeof SOUNDS;
