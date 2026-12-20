export type Point = { x: number; z: number };
export type Disk = Point & { radius: number };
export type ArchiveAction = "strike" | "guard" | "dodge" | "move";
export type Warning = {
  name: string;
  disks: readonly Disk[];
  tell: number;
  damage: number;
  parryable: boolean;
  unblockable: boolean;
};

export const KEEPER_NAME = "The Keeper of the Dry Page";
export const PRESS: Point = { x: 0, z: -5 };
export const PAGES: readonly Point[] = [{ x: -4, z: -3 }, { x: 0, z: -3 }, { x: 4, z: -3 }];

export function keeperMaxHp(party: number) {
  const count = Number.isFinite(party) ? Math.min(4, Math.max(1, Math.floor(party))) : 1;
  return Math.round(1340 * (1 + 0.615 * (count - 1)));
}

export function keeperPhase(hp: number, max: number) {
  return hp <= max * 0.35 ? 3 : hp <= max * 0.65 ? 2 : 1;
}

export function keeperRecovery(hp: number, max: number) {
  return hp <= max * 0.15 ? 0.7 : 0.95;
}

export function rememberAction(history: readonly ArchiveAction[], action: ArchiveAction): ArchiveAction[] {
  return [...history.slice(-2), action];
}

function disk(x: number, z: number, radius: number): Disk {
  return { x, z, radius };
}

export function inkWarning(walkway: boolean): Warning {
  return {
    name: "Rising Ink", disks: (walkway ? [-4, 4] : [-4, 0, 4]).map(x => disk(x, 0, 1.85)),
    tell: 1.35, damage: 25, parryable: false, unblockable: true,
  };
}

export function echoWarning(action: ArchiveAction, from: Point, target: Point): Warning {
  const yaw = Math.atan2(target.x - from.x, target.z - from.z);
  const ahead = (distance: number, radius: number) => disk(from.x + Math.sin(yaw) * distance, from.z + Math.cos(yaw) * distance, radius);
  const footprints = {
    strike: [ahead(2.5, 1.4), ahead(4.5, 1.4)],
    guard: [disk(from.x, from.z, 2)],
    dodge: [disk(target.x, target.z, 1.75)],
    move: [disk(target.x, target.z, 1.35)],
  };
  return {
    name: `Copied ${action}`, disks: footprints[action], tell: 0.9, damage: 22,
    parryable: action === "strike", unblockable: false,
  };
}

export function pageWarning(from: Point, target: Point): Warning {
  const echo = echoWarning("strike", from, target);
  return { ...echo, name: "Quill Cut", tell: 1.05 };
}

export function warningHits(warning: Warning, point: Point) {
  return warning.disks.some(({ x, z, radius }) => Math.hypot(point.x - x, point.z - z) <= radius + 1e-9);
}
