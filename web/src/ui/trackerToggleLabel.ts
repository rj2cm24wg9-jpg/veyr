/** Hover title and pressed state for the quest tracker fold toggle.
 * The title on the button can ellipsize. Pressed means the details are open. */
export function trackerToggleLabel(quest: string, shown: boolean): { title: string; pressed: boolean } {
  return {
    title: `${quest}. ${shown ? "Hide" : "Show"} the quest details`,
    pressed: shown,
  };
}
