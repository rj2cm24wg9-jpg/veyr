/**
 * WATER-01: what the creek's own life sounds like. Every cue is built from the game's oscillators and filtered noise, so
 * there is nothing to download, and each is small: they are heard close by, under everything that matters in a fight.
 */
export type RiverCue = "leap" | "fall" | "rise" | "foot" | "patter" | "land" | "call" | "reeds" | "heron" | "whirr" | "skip" | "sink" | "clack" | "kindle" | "dart";

/** The two voices of `Audio` these are made of. */
export type Voices = {
  tone(freq: number, dur: number, type?: OscillatorType, vol?: number, o?: { to?: number; delay?: number; attack?: number }): void;
  hiss(dur: number, freq: number, vol: number, o?: { type?: BiquadFilterType; to?: number; delay?: number; q?: number }): void;
};

/** Seconds before the same cue may sound again, so that a crowd in the reeds is still only reeds. */
export const REST: Record<RiverCue, number> = { leap: 0.1, fall: 0.1, rise: 0.25, foot: 0.12, patter: 0.09, land: 0.2, call: 2.5, reeds: 0.28, heron: 3, whirr: 0.35, skip: 0.04, sink: 0.1, clack: 0.1, kindle: 1, dart: 0.8 };

export function riverCue(v: Voices, cue: RiverCue, dice: () => number = Math.random) {
  const r = 0.88 + dice() * 0.24;
  /** a bubble closing: the note of water is a short one that rises */
  const plop = (f: number, vol: number, delay = 0) => v.tone(f * r, 0.09, "sine", vol, { to: f * r * 2.1, delay, attack: 0.006 });
  const wash = (dur: number, f: number, vol: number, delay = 0) => v.hiss(dur, f * r, vol, { to: f * 0.45, q: 0.7, delay });
  switch (cue) {
    case "leap": wash(0.16, 2600, 0.07); plop(420, 0.05); break;
    case "fall": wash(0.34, 1900, 0.16); plop(260, 0.13, 0.02); plop(410, 0.06, 0.09); break;
    case "rise": plop(620, 0.045); break;
    case "foot": wash(0.2, 1500, 0.11); plop(330, 0.05, 0.03); break;
    case "patter": wash(0.07, 2300, 0.07); break;
    case "land": wash(0.42, 1700, 0.13); plop(300, 0.07, 0.05); break;
    // a moorhen put up: one hoarse croak that breaks upward
    case "call": v.tone(690 * r, 0.13, "sawtooth", 0.035, { to: 980 * r, attack: 0.012 }); v.hiss(0.13, 2100, 0.03, { q: 4 }); break;
    // and a heron: one long harsh one, that breaks downward
    case "heron": v.tone(300 * r, 0.36, "sawtooth", 0.06, { to: 205 * r, attack: 0.02 }); v.hiss(0.34, 1500 * r, 0.09, { to: 900, q: 2.5 }); break;
    // a stone: off the water, into it, and onto the bank
    case "skip": wash(0.08, 3000, 0.08); plop(540, 0.07); break;
    case "sink": wash(0.12, 1500, 0.07); plop(230, 0.12, 0.01); break;
    case "clack": v.hiss(0.05, 2600 * r, 0.14, { q: 5 }); v.tone(840 * r, 0.05, "triangle", 0.05, { to: 610 * r }); break;
    // a shoal bursting apart just under the face
    case "dart": wash(0.14, 2400, 0.06); plop(540, 0.05, 0.02); break;
    // a lamp catching: a breath, and two soft notes up
    case "kindle": v.hiss(0.22, 1300, 0.06, { to: 2600, q: 0.8 }); v.tone(440, 0.3, "triangle", 0.09, { attack: 0.02 }); v.tone(659, 0.42, "triangle", 0.09, { delay: 0.14, attack: 0.02 }); break;
    // dry wings, twice
    case "whirr": v.hiss(0.12, 4300 * r, 0.045, { to: 5600, q: 3 }); v.hiss(0.16, 5000 * r, 0.035, { delay: 0.1, to: 3600, q: 3 }); break;
    case "reeds": v.hiss(0.3, 3400 * r, 0.05, { to: 5200, q: 0.8 }); v.hiss(0.16, 5200 * r, 0.03, { delay: 0.11, q: 1.4 }); break;
  }
}
