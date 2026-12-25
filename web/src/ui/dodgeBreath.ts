/** Stamina a roll needs before it will start. Game.ts refuses a dodge below this. */
export const DODGE_BREATH = 12;

/**
 * Visible hint on the dodge touch button when a roll will not start.
 * Empty when stamina can pay for one, so the glyph stays bare.
 * A non-finite reading is not a shortfall: the roll gate ignores it too.
 * The chip has to sit on the round button, so it says "No roll" —
 * the same refusal the game speaks as "Out of breath".
 */
export function dodgeBreath(stam: number): string {
  if (!Number.isFinite(stam) || stam >= DODGE_BREATH) return "";
  return "No roll";
}
