/**
 * The job another player is at, or "" for none, told by how long the action lasts: every job is sent as "gather", and Game
 * gives each its own time (rules.ts chopSeconds for an axe, 0.7 for a pick, 0.62 or less by hand, 1.1 to pull someone up or
 * dress a kill, longer for the held revive). Crafting is a menu and sends nothing, so it cannot be shown.
 */
export function doing(action: string, dur: number): string {
  if (action !== "gather") return "";
  const is = (s: number) => Math.abs(dur - s) < 0.005;
  if (is(0.7)) return "Mining";
  if (is(1.2) || is(0.9) || is(0.68)) return "Chopping";
  if (is(1.1) || dur >= 2.5) return "Tending";
  return dur < 0.66 ? "Gathering" : "";
}
