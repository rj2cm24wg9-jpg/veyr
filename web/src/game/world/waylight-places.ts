/**
 * The waylights: five cold lanterns on the first errands out of Hearthfen, where the village lamps stop. Come up to one
 * and it wakes, and stays awake for that character on this device. The last to wake sends a flare down the line to the
 * gate, and from then on the way home is lit. Scenery only: nothing is granted and nothing is sent, so each player of a
 * realm sees their own.
 * `yaw` turns the lantern's arm over the path. Ids are saved: never reuse or rename one.
 */
export const WAYLIGHTS = [
  { id: "gate", x: 3.9, z: 32, yaw: -Math.PI / 2 },
  { id: "flint", x: -8.6, z: 38.2, yaw: Math.PI / 2 },
  { id: "ford", x: 7.4, z: 42.5, yaw: -Math.PI / 2 },
  { id: "glade", x: 1.6, z: 62.5, yaw: -Math.PI / 2 },
  { id: "forest", x: -10.4, z: 77, yaw: Math.PI / 2 },
] as const;
