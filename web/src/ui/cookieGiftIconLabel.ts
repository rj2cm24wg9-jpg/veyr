/** Hover title and accessible name for a Cookie gift drawing.
 *  The blade and the pick are different gifts; the drawing says which. */
export function cookieGiftIconLabel(gift: "blade" | "pick"): string {
  switch (gift) {
    case "blade": return "Cookie's Blade";
    case "pick": return "Cookie's Pickaxe";
  }
}
