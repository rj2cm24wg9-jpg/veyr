/** Accessible names for pinned notice actions. Several notes share the same
 * visible words, so the name says which note. The visible text stays short. */
export function noticeActionLabel(action: "take" | "show" | "put", title: string): string {
  switch (action) {
    case "take": return `Take this work: ${title}`;
    case "show": return `Show ${title} on objective line`;
    case "put": return `Put ${title} back`;
  }
}
