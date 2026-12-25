/** Hover name for one homestead build control.
 *  Place, Rotate and Salvage already speak these words; the title shows
 *  them on hover. Exit is only an X, so this string is its title and its
 *  accessible name, and it names the selected piece when there is one.
 *  Salvage and Remove do not name that piece: the one you take down is
 *  the piece you are aimed at, which this control does not know. A
 *  disabled Place control still says why. */
export function buildControlLabel(
  action: "exit" | "rotate" | "salvage" | "place",
  input: { piece?: string; removing?: boolean; busy?: boolean; valid?: boolean; status?: string } = {},
): string {
  const piece = input.piece ?? "";
  if (action === "exit") {
    const named = piece.trim();
    return named ? `Exit build mode, ${named}` : "Exit build mode";
  }
  if (action === "rotate") return piece ? `Rotate ${piece}` : "Rotate";
  if (action === "salvage") return input.removing ? "Leave salvage mode" : "Enter salvage mode";
  const name = input.removing ? "Remove piece" : `Place ${piece}`;
  if (input.busy) return `${name}, busy`;
  if (!input.valid) return `${name}, ${input.status || "not ready"}`;
  return name;
}
