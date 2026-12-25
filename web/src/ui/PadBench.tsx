import type { GameApi, Hud } from "../game/Game";
import { PadButton } from "./PadGlyph";
import { padHotbarMove } from "./padBench";

/**
 * A button the menu controller presses for Y (`data-pad-y`): never drawn, so it is not a stop for the
 * highlight and a mouse or finger cannot reach it.
 */
export const PadY = ({ press }: { press: () => void }) => <button type="button" hidden data-pad-y="" onClick={press} />;

/** In the backpack: Y puts the chosen item on the hotbar or takes it off, without walking down to the slots. */
export function PadHotbar({ api, slots, id }: { api: GameApi; slots: Hud["hotbar"]["slots"]; id: string }) {
  const move = padHotbarMove(slots, id);
  if (!move) return <p className="vm-sub" style={{ flexBasis: "100%", margin: 0 }}>Hotbar full: choose a slot to replace.</p>;
  return (
    <p className="vm-sub" style={{ flexBasis: "100%", margin: 0 }}>
      <PadButton code={3} /> {move.type === "assign" ? "Put on the hotbar" : "Take off the hotbar"}
      <PadY press={() => (move.type === "assign" ? api.hotbarAssign(move.slot, id) : api.hotbarClear(move.slot))} />
    </p>
  );
}
