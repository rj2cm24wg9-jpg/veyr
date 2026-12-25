/**
 * Visible label for one dialogue barter.
 * Every button shows the exchange. One the player cannot afford is only
 * disabled, and the reason is added again in the accessible name. Say it
 * on the button too, in different words, so that name does not stutter.
 * A barter they can make is unchanged. Only a strict shortfall counts.
 */
export function talkTradeLabel(label: string, ok: boolean): string {
  if (ok !== false) return label;
  const text = label.trim();
  return text ? `${text}, short on materials` : "Short on materials";
}
