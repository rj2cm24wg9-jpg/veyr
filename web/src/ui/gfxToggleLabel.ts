/** Hover title and spoken name for one On/Off fine-tune choice.
 * The button shows only "On" or "Off". The name says which setting
 * that choice is, and whether the choice is on or off. */
export function gfxToggleLabel(setting: string, on: boolean): string {
  return `${setting}, ${on ? "on" : "off"}`;
}
