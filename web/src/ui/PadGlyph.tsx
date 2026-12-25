import { LB, PAD_NAMES, SHIFT, padCode, padLabel, type PadAction } from "../input/pad";

const FACE = ["a", "b", "x", "y"];
const ARROWS: Record<number, string> = { 12: "M12 5l4 5H8z", 13: "M12 19l4-5H8z", 14: "M5 12l5-4v8z", 15: "M19 12l-5-4v8z" };

/** One controller button as it looks on the pad: coloured letters, bumpers, triggers, sticks, the D-pad arm. */
export function PadButton({ code }: { code: number }) {
  if (code >= SHIFT) return <span className="vm-pad-chord"><PadButton code={LB} /><i aria-hidden="true">+</i><PadButton code={code - SHIFT} /></span>;
  const name = PAD_NAMES[code] ?? "?";
  if (code < 4) return <b className={`vm-pad-b is-${FACE[code]}`} role="img" aria-label={name}>{name}</b>;
  if (code >= 12)
    return (
      <svg className="vm-pad-b is-dpad" viewBox="0 0 24 24" role="img" aria-label={name}>
        <path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" />
        <path className="on" d={ARROWS[code]} />
      </svg>
    );
  if (code === 8 || code === 9)
    return (
      <svg className="vm-pad-b is-round" viewBox="0 0 24 24" role="img" aria-label={name}>
        <circle cx="12" cy="12" r="11" />
        <path className="on" d={code === 9 ? "M7 8h10M7 12h10M7 16h10" : "M6 7h8v7H6zM10 10h8v7h-8z"} />
      </svg>
    );
  return <b className={`vm-pad-b ${code >= 10 ? "is-stick" : code >= 6 ? "is-trigger" : "is-bumper"}`} role="img" aria-label={name}>{name}</b>;
}

/** The button an action is on now, as the player has bound it. */
export const PadGlyph = ({ action }: { action: PadAction }) => <PadButton code={padCode(action)} />;
export const actionLabel = (action: PadAction) => padLabel(padCode(action));
