/** Tooltip for a homestead build control. The visible word is shorter than
 *  the accessible name, and a disabled Place or Remove still has to say
 *  why. The title uses the same words as that name. */
export function homesteadBuildLabel(state:
  | { control: "entry" }
  | { control: "rotate"; piece: string }
  | { control: "salvage"; removing: boolean }
  | { control: "place"; piece: string; removing: boolean; busy: boolean; valid: boolean; status: string }
): string {
  switch (state.control) {
    case "entry":
      return "Open homestead building";
    case "rotate":
      return `Rotate ${state.piece}`;
    case "salvage":
      return state.removing ? "Leave salvage mode" : "Enter salvage mode";
    case "place":
      // Same expression as the Place / Remove button's aria-label.
      return `${state.removing ? "Remove piece" : `Place ${state.piece}`}${state.busy ? ", busy" : !state.valid ? `, ${state.status || "not ready"}` : ""}`;
  }
}
