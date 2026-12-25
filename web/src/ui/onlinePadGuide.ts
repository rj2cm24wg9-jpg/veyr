/**
 * One line for the Online screens when this device is in Xbox mode.
 *
 * A is button 0. PadMenu.confirm activates the highlighted control:
 * a button is pressed, and a text field opens the letter pad.
 * B is button 1. PadMenu.back leaves. The character list is `.vm-creator`
 * and every other phase is `.vm-panel-screen`. Neither is in NO_BACK,
 * and each phase has a Back control, so B does go back.
 * Any other platform gets an empty string, so a phone or a computer
 * never sees button names.
 */
export function onlinePadGuide(platform: string | null): string {
  if (platform !== "xbox") return "";
  return "A confirms. B goes back.";
}
