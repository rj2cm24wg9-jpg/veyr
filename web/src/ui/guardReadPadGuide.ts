import type { Platform } from "../input/platform";

/**
 * Which controller button the guard read is asking for.
 * On a television the shield button is not drawn, and the corner legend
 * says "Hold: block" beside a glyph. This line names the bound button in
 * words, and only while this reading is the shield: the parry light, or a
 * note that says to raise it. A dodge, a riposte and a quiet plaque say
 * nothing here. Block is held, so the word is hold.
 * Empty off Xbox. If the binding has no name, it says so rather than
 * inventing a button.
 */
export function guardReadPadGuide(platform: Platform | null, blockButton: string, light: string, note: string): string {
  if (platform !== "xbox") return "";
  const asking = light.includes("is-parry") || /shield|raise as it closes/.test(note);
  if (!asking) return "";
  const name = blockButton.trim();
  if (!name || name === "?") return "No controller button blocks.";
  return `Hold ${name} to block.`;
}
