/** Recovery above this clears the winded stamina bar. Zero, so only a fully spent pool (stam <= 0) is winded. */
export const STAMINA_WINDED_CLEAR = 0;

/** HUD-only. A pool with no maximum is never winded, and any stamina above the clear line is back to normal. */
export function staminaWinded(stam: number, maxStam: number): boolean {
  if (maxStam <= 0) return false;
  return stam <= STAMINA_WINDED_CLEAR;
}
