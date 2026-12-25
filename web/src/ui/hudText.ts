// HUD text size: a player setting kept in localStorage `veyrmarch.hudText` and written to
// <html data-hud-text="..."> so the stylesheet can step the HUD's type tokens up. "standard" is the
// shipped look and writes no attribute. The boss's spoken line sits outside those containers, so the
// same caption step is also written as the unitless `--hud-caption-px` (omitted at standard).
export const HUD_TEXT_SIZES = ["standard", "large", "largest"] as const;
export type HudTextSize = (typeof HUD_TEXT_SIZES)[number];
export const HUD_TEXT_LABEL: Record<HudTextSize, string> = { standard: "Standard", large: "Large", largest: "Largest" };
const KEY = "veyrmarch.hudText";
const CAPTION_BASE = 12;
const CAPTION_STEP: Record<Exclude<HudTextSize, "standard">, number> = { large: 13, largest: 14 };
const CAPTION_VAR = "--hud-caption-px";

/** Boss speech keeps clamp(16px, 3vw, 24px), multiplied by the caption step over the 12px standard. */
export const HUD_CAPTION_FONT =
  `clamp(calc(16px * var(${CAPTION_VAR}, ${CAPTION_BASE}) / ${CAPTION_BASE}), calc(3vw * var(${CAPTION_VAR}, ${CAPTION_BASE}) / ${CAPTION_BASE}), calc(24px * var(${CAPTION_VAR}, ${CAPTION_BASE}) / ${CAPTION_BASE}))`;

/** Any stored value that is not a known size reads as "standard". */
export function parseHudText(raw: unknown): HudTextSize {
  return (HUD_TEXT_SIZES as readonly unknown[]).includes(raw) ? (raw as HudTextSize) : "standard";
}

export function hudText(): HudTextSize {
  try {
    return parseHudText(localStorage.getItem(KEY));
  } catch {
    return "standard";
  }
}

type Root = {
  dataset: Record<string, string | undefined>;
  style?: { setProperty(name: string, value: string): void; removeProperty(name: string): void };
};

export function applyHudText(size: HudTextSize = hudText(), root: Root = document.documentElement) {
  if (size === "standard") {
    delete root.dataset.hudText;
    root.style?.removeProperty(CAPTION_VAR);
    return;
  }
  root.dataset.hudText = size;
  root.style?.setProperty(CAPTION_VAR, String(CAPTION_STEP[size]));
}

export function setHudText(size: HudTextSize, root?: Root) {
  try {
    if (size === "standard") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, size);
  } catch {
    /* storage may be off: the size still applies for this visit */
  }
  applyHudText(size, root);
}
