// HUD text size: a player setting kept in localStorage `veyrmarch.hudText` and written to
// <html data-hud-text="..."> so the stylesheet can step the HUD's type tokens up. "standard" is the
// shipped look and writes no attribute.
export const HUD_TEXT_SIZES = ["standard", "large", "largest"] as const;
export type HudTextSize = (typeof HUD_TEXT_SIZES)[number];
export const HUD_TEXT_LABEL: Record<HudTextSize, string> = { standard: "Standard", large: "Large", largest: "Largest" };
const KEY = "veyrmarch.hudText";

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

type Root = { dataset: Record<string, string | undefined> };

export function applyHudText(size: HudTextSize = hudText(), root: Root = document.documentElement) {
  if (size === "standard") delete root.dataset.hudText;
  else root.dataset.hudText = size;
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
