/** Hover title for one pause-menu button.
 *  Resume returns to play. Journal opens the journal.
 *  Characters and quit both leave through toTitle. A live session writes
 *  where you are first (the heartbeat); with no session there is nothing
 *  further to write. The leave does not say progress is discarded. */
export function pauseMenuTitle(action: "resume" | "journal" | "characters" | "quit", online: { solo: boolean } | null): string {
  if (action === "resume") return "Return to play";
  if (action === "journal") return "Open the journal";
  if (action === "characters") {
    return online ? "Return to your characters. Your place is saved." : "Return to your characters.";
  }
  if (online && !online.solo) return "Leave this world and return to your characters. Your place is saved.";
  if (online) return "Save where you are and return to your characters.";
  return "Return to your characters.";
}
