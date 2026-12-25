/** Accessible names for pinned notice actions. Several notes share the same
 * visible words, so the name says which note. The visible text stays short.
 * The tooltip uses this same string. */
export function noticeActionLabel(action: "take" | "show" | "put", title: string): string {
  switch (action) {
    case "take": return `Take this work: ${title}`;
    case "show": return `Show ${title} on objective line`;
    case "put": return `Put ${title} back`;
  }
}

/** Hover and accessible name for leaving the board for the full Journal.
 *  The visible words are the same, so the tooltip and the reader share this. */
export function noticeJournalLabel(): string {
  return "Open the Journal";
}
