/**
 * STEVIE-04: boss cutscenes and recorded boss lines. Pure data (no engine imports), so the game, the
 * boss modules and the tests read one source.
 *
 * The voice files are /audio/vo/<vo>.opus and .m4a (Docs/audio/VO_MANIFEST.md has how they were made
 * and their terms). Subtitle times are seconds into the take, measured on the shipped file.
 */
export type CutLine = { at: number; text: string };
export type Cutscene = {
  /** the boss it introduces */
  boss: string;
  /** recorded take under /audio/vo/ */
  vo: string;
  /** seconds: the length of the take, and of the scene */
  length: number;
  lines: CutLine[];
  /** camera shots in order, each from `at` seconds: where it stands relative to the boss and what it looks at */
  shots: { at: number; kind: "wide" | "face" | "low" | "shoulder" }[];
};
export type BossLine = { vo: string; text: string };

export const STEVIE_INTRO: Cutscene = {
  boss: "stevie",
  vo: "stevie_intro",
  length: 13.6,
  lines: [
    { at: 0, text: "Gus. Sal. Pete. My whole kitchen crew, flattened." },
    { at: 7.1, text: "Nobody shuts down MY grill!" },
    { at: 9.5, text: "You want the Golden Patty?" },
    { at: 11.1, text: "Come and get it... well done!" },
  ],
  shots: [
    { at: 0, kind: "wide" },
    { at: 4.4, kind: "face" },
    { at: 9.4, kind: "low" },
    { at: 11.8, kind: "shoulder" },
  ],
};
export const STEVIE_RAGE: BossLine = { vo: "stevie_rage", text: "Apron's OFF! The lunch rush starts NOW! ORDER UP!" };
export const STEVIE_FALL: BossLine = { vo: "stevie_fall", text: "Ugh... I was only... flipping burgers..." };

/** The cutscene that plays before a boss's first fight, if it has one. */
export const CUTSCENES: Record<string, Cutscene> = { stevie: STEVIE_INTRO };

/** The subtitle showing `t` seconds into a scene ("" before the first line). */
export function cutLineAt(c: Cutscene, t: number): string {
  let text = "";
  for (const l of c.lines) if (t >= l.at) text = l.text;
  return text;
}

/** Which shot is on `t` seconds in, and how far through it (0..1). */
export function cutShotAt(c: Cutscene, t: number): { kind: Cutscene["shots"][number]["kind"]; u: number; i: number } {
  let i = 0;
  for (let j = 0; j < c.shots.length; j++) if (t >= c.shots[j].at) i = j;
  const a = c.shots[i].at;
  const b = i + 1 < c.shots.length ? c.shots[i + 1].at : c.length;
  return { kind: c.shots[i].kind, u: Math.max(0, Math.min(1, (t - a) / Math.max(0.001, b - a))), i };
}
