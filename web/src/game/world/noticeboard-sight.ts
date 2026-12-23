/** Beside the road, between where a new character wakes and the bell; its face is turned to whoever walks up from the south. */
export const BOARD = { x: -2.1, z: -15.3, rot: Math.PI - 0.5 };

/** Where the board stands from the eye on the last frame that drew it: metres ahead, metres to the side. */
const sight = { ahead: Infinity, side: 0, at: -Infinity };

/** `eye` is the camera's world matrix: its third column points backwards, its fourth is where it stands. */
export function sightBoard(eye: ArrayLike<number>, at: number) {
  const fx = -eye[8], fz = -eye[10], l = Math.hypot(fx, fz) || 1;
  const dx = BOARD.x - eye[12], dz = BOARD.z - eye[14];
  sight.ahead = (dx * fx + dz * fz) / l;
  sight.side = Math.abs(dx * fz - dz * fx) / l;
  sight.at = at;
}

/** How far ahead of the eye the board may stand: the follow camera trails 5.8 m behind the player, 7.2 m on an upright phone. */
export const REACH = { first: 3.4, wide: 8.4, tall: 9.8 };

/** Standing up to the board and looking at it. */
export function canRead(reach: number, now: number) {
  return now - sight.at < 1500 && sight.ahead > 0.4 && sight.ahead < reach && sight.side < 2;
}
