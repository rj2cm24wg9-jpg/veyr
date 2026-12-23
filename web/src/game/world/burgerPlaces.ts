export const BURGER_GATE = {
  id: "barley_arch", name: "Barley Arch", sub: "A toasted arch beyond the barley track.",
  nameApprovedBy: "Charlie",
  x: -130, z: 65, yaw: 0, radius: 12, portalRadius: 3.2,
} as const;

export const WAYFARERS_REST = {
  id: "wayfarers_rest", name: "Wayfarer's Rest", sub: "A quiet turnout off the Kingsroad.",
  nameApprovedBy: "Charlie",
  x: -130, z: 39, radius: 9,
} as const;

export const BURGER_RETURN = { x: BURGER_GATE.x, z: BURGER_GATE.z - 6, yaw: Math.PI } as const;
export const BURGER_EXIT = { x: 0, z: 7, portalRadius: 2.6 } as const;
export const BURGER_ARRIVAL = { x: BURGER_EXIT.x, z: BURGER_EXIT.z + 4.5, yaw: 0 } as const;

export const BURGER_TRACK = {
  clearance: 1.5,
  points: [[-128, 0.8], [-128, 12], [-130, 26], [WAYFARERS_REST.x, WAYFARERS_REST.z],
    [BURGER_RETURN.x, BURGER_RETURN.z], [BURGER_GATE.x, BURGER_GATE.z]],
} as const;

export const BURGER_PLACES = [WAYFARERS_REST, BURGER_GATE] as const;

// W01 terrain-mask enforcement pending: these are survey footprints only.
export const BURGER_PROTECTION = {
  zone: "kingdom",
  anchor: { id: "portal:burger-land:entrance", place: BURGER_GATE.id, portal: "kingdom_burger",
    x: BURGER_GATE.x, z: BURGER_GATE.z, yaw: BURGER_GATE.yaw, radius: 8 },
  corridor: BURGER_TRACK,
  landings: [
    { zone: "kingdom", ...BURGER_RETURN, radius: 1.5 },
    { zone: "burger", ...BURGER_ARRIVAL, radius: 1.5 },
  ],
} as const;

export function burgerPlaceAt(x: number, z: number) {
  return BURGER_PLACES.find((p) => Math.hypot(x - p.x, z - p.z) < p.radius);
}
