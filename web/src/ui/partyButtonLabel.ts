/** Hover title and accessible name for a party or co-op button.
 * Join, Share, Copy Code, Enter, Play, Leave and Delete still show those short words.
 * The name says which action, and the player and realm when those are already known.
 * A code stands for a realm that has no name yet. The same string is the title and the aria-label.
 * This screen has no kick control. */
export function partyButtonLabel(
  action:
    | "joinWorld"
    | "join"
    | "invite"
    | "copy"
    | "copied"
    | "enter"
    | "play"
    | "leave"
    | "reallyLeave"
    | "delete"
    | "reallyDelete",
  who: { player?: string | null; realm?: string | null; code?: string | null } = {},
): string {
  const player = who.player?.trim() ?? "";
  const realm = who.realm?.trim() ?? "";
  const code = who.code?.trim() ?? "";
  let head: string;
  switch (action) {
    case "joinWorld":
      head = "Join a world";
      break;
    case "join":
      head = code ? `Join ${code}` : "Join";
      break;
    case "invite":
      head = realm && code ? `Share ${realm}, code ${code}` : realm ? `Share ${realm}` : code ? `Share code ${code}` : "Share";
      break;
    case "copy":
    case "copied": {
      const verb = action === "copied" ? "Copied" : "Copy";
      head = code && realm ? `${verb} code ${code} for ${realm}` : code ? `${verb} code ${code}` : realm ? `${verb} code for ${realm}` : `${verb} code`;
      break;
    }
    case "enter":
      head = realm ? `Enter ${realm}` : "Enter world";
      break;
    case "play":
      head = realm ? `Play ${realm}` : "Play";
      break;
    case "leave":
      head = realm ? `Leave ${realm}` : "Leave";
      break;
    case "reallyLeave":
      head = realm ? `Really leave ${realm}` : "Really leave";
      break;
    case "delete":
      head = realm ? `Delete ${realm}` : "Delete";
      break;
    case "reallyDelete":
      head = realm ? `Really delete ${realm}` : "Really delete";
      break;
  }
  if (!player) return head;
  return head.includes(",") ? `${head}, as ${player}` : `${head} as ${player}`;
}
