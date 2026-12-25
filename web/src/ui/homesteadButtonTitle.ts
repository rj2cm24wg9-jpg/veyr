/** Hover text for homestead buttons that already name the action.
 *  The title is the same words as that button's aria-label. */
export function homesteadButtonTitle(action: "open" | "exit"): string;
export function homesteadButtonTitle(action: "close", chestName: string): string;
export function homesteadButtonTitle(action: "open" | "exit" | "close", chestName = ""): string {
  if (action === "open") return "Open homestead building";
  if (action === "exit") return "Exit build mode";
  return `Close ${chestName}`;
}
