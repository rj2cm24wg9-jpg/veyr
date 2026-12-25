import { PAD_ACTIONS, padLabel, type PadAction } from "../input/pad.ts";

/**
 * The job a glyph should say, in the action's own words.
 * Text after the first comma stays on the controller list in settings;
 * the glyph keeps the first clause so a television can read it.
 * "Menu" is already the button's name, so that one adds nothing.
 */
export function padGlyphJob(action: PadAction): string {
  return PAD_ACTIONS[action][1].split(",")[0].trim();
}

/** "A = Target lock". The button name alone when it already says the job. */
export function padGlyphGuide(action: PadAction, code: number): string {
  const name = padLabel(code);
  const job = padGlyphJob(action);
  if (!job || name.toLowerCase() === job.toLowerCase()) return name;
  return `${name} = ${job}`;
}
