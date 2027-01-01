/** How long the boxes of a quiet HUD stand before they are measured again, ms. */
const QUIET = 500;

/** Whether the HUD's boxes are to be measured now, which makes the browser lay the page out there and then: always while
 * `live` (a fight, or a word in the air), else when the boxes shown or the screen are not the same, or `QUIET` has gone by. */
export function boxWatch() {
  let at = -Infinity, was = "", had: readonly unknown[] = [];
  return (now: number, live: boolean, screen: string, shown: readonly unknown[]): boolean => {
    if (!live && now - at < QUIET && screen === was && shown.length === had.length && shown.every((e, i) => e === had[i])) return false;
    at = now;
    was = screen;
    had = shown;
    return true;
  };
}
