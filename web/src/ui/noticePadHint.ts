/** Words for the open noticeboard while a controller is in use.
 * Menus confirm with button 0 and leave with button 1 (`padMenu.ts`).
 * Those faces are named A and B (`PAD_NAMES` in `pad.ts`). Play rebinding does not move them. */
export function noticePadHint(pad: boolean): string {
  if (!pad) return "";
  return "A chooses or takes a notice. B goes back.";
}
