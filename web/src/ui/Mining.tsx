import { useEffect, useRef } from "react";
import { ArrowUpFromLine, FoldVertical, PackageOpen, RefreshCw } from "lucide-react";
import type { GameApi, Hud } from "../game/Game";
import { codes, keyLabel, type Binding } from "../game/bindings";

/** On a gamepad these are the D-pad (PAD_DOWN in Game.ts). */
const PAD: Partial<Record<Binding, string>> = { putBack: "←", nextEarth: "→", climbOut: "↓" };
// a mouse click never takes the focus: Space is for dodging, and would press the button again
const press = { onPointerDown: (e: React.PointerEvent) => { if (e.pointerType === "mouse") e.preventDefault(); } };

/** Where the miner is and what they can put back. It takes the homestead button's place while there is ground to work. */
export function Mining({ dig, api, pad }: { dig: NonNullable<Hud["dig"]>; api: GameApi; pad: boolean }) {
  const { depth, layer, choice, choices, canClimb, level } = dig;
  // ground is put back for as long as the button is held, so it begins on the way down and the click that follows is spent
  const held = useRef(false);
  const release = () => api.press("putBackUp");
  useEffect(() => () => { if (held.current) api.press("putBackUp"); }, [api]);
  const lay = {
    onPointerDown: (e: React.PointerEvent) => {
      press.onPointerDown(e);
      held.current = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the press still counts */ }
      api.press("putBack");
    },
    onPointerUp: release,
    onPointerCancel: () => { held.current = false; release(); },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => { if (held.current) held.current = false; else { api.press("putBack"); release(); } },
  };
  const key = (action: Binding) => <kbd>{pad ? PAD[action] : keyLabel(codes(action)[0])}</kbd>;
  return (
    <section className="vm-home-entry vm-mining" aria-label="Mining">
      {depth !== null && <p><b>{depth} m down</b> <span>{layer}</span></p>}
      <div>
        <button {...lay} disabled={!choice} aria-label={choice ? `Put back ${choice.name}, ${choice.n} left` : "Nothing to put back"}>
          <PackageOpen size={17} /> <span>{choice ? `${choice.name} ×${choice.n}` : "Nothing dug"}</span> {key("putBack")}
        </button>
        {choices > 1 && <button {...press} onClick={() => api.press("nextEarth")} aria-label="Change what to put back"><RefreshCw size={16} /> {key("nextEarth")}</button>}
        <button {...press} onClick={() => api.press("levelGround")} aria-label="Level the ground" aria-pressed={level} title="Level the ground"><FoldVertical size={17} /> {!pad && key("levelGround")}</button>
        {canClimb && <button {...press} onClick={() => api.press("climbOut")} aria-label="Climb out"><ArrowUpFromLine size={17} /> <span className="vm-mining-word">Climb out</span> {key("climbOut")}</button>}
      </div>
    </section>
  );
}
