import { ArrowUpFromLine, PackageOpen, RefreshCw } from "lucide-react";
import type { GameApi, Hud } from "../game/Game";
import { codes, keyLabel, type Binding } from "../game/bindings";

const key = (action: Binding) => keyLabel(codes(action)[0]);

/** Where the miner is and what they can put back. It takes the homestead button's place while there is ground to work. */
export function Mining({ dig, api, pad }: { dig: NonNullable<Hud["dig"]>; api: GameApi; pad: boolean }) {
  const { depth, layer, choice, choices, canClimb } = dig;
  return (
    <section className="vm-home-entry vm-mining" aria-label="Mining">
      {depth !== null && <p><b>{depth} m down</b> <span>{layer}</span></p>}
      <div>
        <button disabled={!choice} onClick={() => api.press("putBack")} aria-label={choice ? `Put back ${choice.name}, ${choice.n} left` : "Nothing to put back"}>
          <PackageOpen size={17} /> <span>{choice ? `${choice.name} ×${choice.n}` : "Nothing dug"}</span> {!pad && <kbd>{key("putBack")}</kbd>}
        </button>
        {choices > 1 && <button onClick={() => api.press("nextEarth")} aria-label="Change what to put back"><RefreshCw size={16} /> {!pad && <kbd>{key("nextEarth")}</kbd>}</button>}
        {canClimb && <button onClick={() => api.press("climbOut")} aria-label="Climb out"><ArrowUpFromLine size={17} /> <span className="vm-mining-word">Climb out</span> {!pad && <kbd>{key("climbOut")}</kbd>}</button>}
      </div>
    </section>
  );
}
