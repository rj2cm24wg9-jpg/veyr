import type { Platform } from "../input/platform";

/**
 * One television line for moving a conversation on.
 * The talk menu uses the face buttons, not the combat layout: A confirms
 * (padMenu button 0) and B leaves (button 1). Confirming the box finishes a
 * line that is still appearing, then advances or closes; a highlighted
 * reply, trade or shop button takes that press instead. B clears the rest
 * and closes, except while a reply is waiting — including on earlier lines,
 * where the replies are not listed yet. Empty off Xbox, or when a controller
 * is not what the player is using.
 */
export type CapTalkPadTalk = {
  more: boolean;
  choices?: readonly unknown[] | null;
  trades?: readonly unknown[] | null;
  shop?: string | null;
};

const REPLIES = "Press A to finish this line, or to take the highlighted reply when it has finished. B does not close.";
const MORE = "Press A to finish this line, or to go on when it has finished. B closes unless a reply is still to come.";
const OFFER = "Press A to finish this line, or to use the highlighted button when it has finished. Press B to close.";
const END = "Press A to finish this line, or to close it when it has finished. Press B to close.";

export function capTalkPadGuide(platform: Platform | null, pad: boolean, talk: CapTalkPadTalk | null | undefined): string {
  if (platform !== "xbox" || !pad || !talk) return "";
  // Earlier lines keep choices off the box, so A still advances. A reply
  // listed on this line wins over a shop or a trade: A takes the reply.
  if (talk.more) return MORE;
  if ((talk.choices?.length ?? 0) > 0) return REPLIES;
  if ((talk.trades?.length ?? 0) > 0 || !!talk.shop) return OFFER;
  return END;
}
