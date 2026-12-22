// Feature flags: localStorage `veyrmarch.ff.<name>` = "1". Off until accepted (backlog A.1); accepted ones are listed in ACCEPTED.
// Active names are written to <html data-ff="..."> so styles can follow them.
const NAMES = ["u01", "u20", "ktx2", "gobkit", "riposte", "movesets", "poise", "cb09", "cb10", "feel", "reacts", "cb11", "cb12", "cb13", "cb14", "cb16", "cb15", "perception"] as const; // ktx2: GX-B02, model atlases from KTX2 files; gobkit: named NPCs wear the Gobkit bodies (chibi, off until the owner accepts the look)
export type Flag = (typeof NAMES)[number];

/** Accepted flags are on for everyone; `veyrmarch.ff.<name>` = "0" still turns one off on a device. */
export const ACCEPTED: readonly Flag[] = ["poise", "reacts", "riposte", "movesets", "cb09"]; // CB-03 poise and stagger, hit reactions, boss poise and Bram's third phase (PR #81); CB-04 parry riposte and guard break; CB-02 sword, mace and spear movesets; CB-09 daggers, quickstep and backstab

export function ff(name: Flag): boolean {
  let v: string | null = null;
  try {
    v = localStorage.getItem(`veyrmarch.ff.${name}`);
  } catch {
    /* no storage: the default below */
  }
  return v === "1" || (v !== "0" && ACCEPTED.includes(name));
}

export function applyFlags(root: HTMLElement = document.documentElement) {
  const on = NAMES.filter(ff);
  if (on.length) root.dataset.ff = on.join(" ");
  else delete root.dataset.ff;
}
