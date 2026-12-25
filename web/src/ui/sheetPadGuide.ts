/**
 * Plain controller line for a screen with section tabs, a close, or both.
 * LB and RB cycle the section tabs. B presses Close.
 * A screen with neither says nothing, so no empty hint is shown.
 */
export function sheetPadGuide(screen: { sections: boolean; closes: boolean }): string {
  const move = screen.sections ? "LB and RB move between sections" : "";
  const shut = screen.closes ? "B closes" : "";
  if (move && shut) return `${move}. ${shut}.`;
  if (move) return `${move}.`;
  if (shut) return `${shut}.`;
  return "";
}
