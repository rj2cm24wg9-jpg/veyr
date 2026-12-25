/** Accessible name for an Online world-card button. Play, Delete and Leave
 * are the same words on every card, so the name says which world. Really
 * delete and Really leave are the confirm step and name the world too.
 * The visible text stays short. The same string is the title and the aria-label. */
export function onlineWorldActionLabel(
  action: "play" | "delete" | "leave" | "reallyDelete" | "reallyLeave",
  name: string,
): string {
  switch (action) {
    case "play":
      return `Play ${name}`;
    case "delete":
      return `Delete ${name}`;
    case "leave":
      return `Leave ${name}`;
    case "reallyDelete":
      return `Really delete ${name}`;
    case "reallyLeave":
      return `Really leave ${name}`;
  }
}
