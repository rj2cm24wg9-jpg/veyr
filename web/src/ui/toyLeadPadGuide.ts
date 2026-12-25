/**
 * How to follow the toy lead with a controller.
 * The pickup button already shows the interact button, so this does not
 * repeat it. Walking is the left stick (input/padPlay.ts). The D-pad opens
 * the bag and crafting, and face buttons are not how the arrow is followed.
 * Empty when this is not controller play, or when the arrow is not up.
 */
export function toyLeadPadGuide(pad: boolean, following: boolean): string {
  if (!pad || !following) return "";
  return "Move the way the arrow points with the left stick.";
}
