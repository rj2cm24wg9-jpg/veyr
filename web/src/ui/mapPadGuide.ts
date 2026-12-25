/** Words for the controls the survey chart already answers to.
 *  The menu moves between marks with the left stick and the D-pad,
 *  scrolls the open map with the right stick, and closes on B and Menu.
 *  Nothing zooms the chart, so no zoom button is named. */
export function mapPadGuide(back: string, menu: string): string {
  const b = back.trim();
  const m = menu.trim();
  const close = b && m ? `${b} or ${m} closes the map.` : b ? `${b} closes the map.` : m ? `${m} closes the map.` : "";
  const move = "Left stick or D-pad moves between marks. Right stick scrolls the map.";
  return close ? `${move} ${close}` : move;
}
