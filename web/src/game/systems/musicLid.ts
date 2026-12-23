/** The music box's open lid stands along its -z edge, 1.7 to either side of the middle (world/dungeon.ts): from there it hides what lies on the box. */
export function lidHides(bearing: number) {
  // the angle off -z, 0 when looking straight through the lid
  const off = Math.acos(Math.max(-1, Math.min(1, -Math.cos(bearing))));
  return off < 1.2;
}
