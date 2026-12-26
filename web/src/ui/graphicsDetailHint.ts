/**
 * One line inside Fine-tune for an Xbox player.
 * PadMenu moves the highlight with the left stick or the D-pad and A clicks
 * it, the right stick scrolls the open menu, and B leaves that screen.
 * Those are the raw buttons, not rebound play actions. Empty off Xbox, so a
 * phone or a computer never sees it.
 */
export const GRAPHICS_DETAIL_PAD_HINT =
  "Move with the left stick or D-pad. A picks the highlighted setting. Right stick scrolls. B goes back.";

export function graphicsDetailPadHint(platform: string | null | undefined): string {
  if (platform !== "xbox") return "";
  return GRAPHICS_DETAIL_PAD_HINT;
}
