import { LB, PAD_NAMES, SHIFT, padCode, padLabel, type PadAction } from "../input/pad";
import { padGlyphGuide } from "./padGlyphGuide";

const FACE = ["a", "b", "x", "y"];
const ARROWS: Record<number, string> = { 12: "M12 5l4 5H8z", 13: "M12 19l4-5H8z", 14: "M5 12l5-4v8z", 15: "M19 12l-5-4v8z" };

/** One controller button as it looks on the pad: coloured letters, bumpers, triggers, sticks, the D-pad arm.
 *  `decorative` is the picture beside a written guide, so the letter is not named a second time. */
export function PadButton({ code, decorative = false }: { code: number; decorative?: boolean }) {
  if (code >= SHIFT) return <span className="vm-pad-chord"><PadButton code={LB} decorative={decorative} /><i aria-hidden="true">+</i><PadButton code={code - SHIFT} decorative={decorative} /></span>;
  const name = PAD_NAMES[code] ?? "?";
  const spoken = decorative ? { "aria-hidden": true as const } : { role: "img" as const, "aria-label": name };
  if (code < 4) return <b className={`vm-pad-b is-${FACE[code]}`} {...spoken}>{name}</b>;
  if (code >= 12)
    return (
      <svg className="vm-pad-b is-dpad" viewBox="0 0 24 24" {...spoken}>
        <path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" />
        <path className="on" d={ARROWS[code]} />
      </svg>
    );
  if (code === 8 || code === 9)
    return (
      <svg className="vm-pad-b is-round" viewBox="0 0 24 24" {...spoken}>
        <circle cx="12" cy="12" r="11" />
        <path className="on" d={code === 9 ? "M7 8h10M7 12h10M7 16h10" : "M6 7h8v7H6zM10 10h8v7h-8z"} />
      </svg>
    );
  return <b className={`vm-pad-b ${code >= 10 ? "is-stick" : code >= 6 ? "is-trigger" : "is-bumper"}`} {...spoken}>{name}</b>;
}

/** The button an action is on now, as the player has bound it, with plain words for what it does. */
export function PadGlyph({ action }: { action: PadAction }) {
  const code = padCode(action);
  const guide = padGlyphGuide(action, code);
  const stated = guide !== padLabel(code);
  return (
    <span className="vm-pad-chord" role="img" aria-label={guide} title={guide}>
      <PadButton code={code} decorative />
      {stated ? <span aria-hidden="true" style={{ font: "500 var(--fs-body-l)/1.2 var(--font-body)", whiteSpace: "nowrap" }}>{guide}</span> : null}
    </span>
  );
}
export const actionLabel = (action: PadAction) => padLabel(padCode(action));
