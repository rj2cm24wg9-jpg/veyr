export const ANVIL_DROP = {
  name: "anvil-drop", range: 3.6, min: 1.6, tell: 1.4, active: 0.23, recover: 1.1,
  shape: 0, size: 1.6, dmg: 34, lunge: 0, knock: 2.6,
  tellPose: "charge", hitPose: "heavy", ground: true, color: 0xff8758, cooldown: 2,
} as const;

const ANVIL_OFFSET = 3.1;

export const isArmourySideKnight = (kind: string, key: string) => kind === "keep_knight" && key === "kk2";

export function armourySideAttackAllowed(kind: string, key: string, attack: string, hpFraction: number): boolean {
  const pressed = isArmourySideKnight(kind, key) && hpFraction <= 0.5;
  return attack === ANVIL_DROP.name ? pressed : attack !== "cleave" || !pressed;
}

export function anvilDropCenter(x: number, z: number, yaw: number): [number, number] {
  return [x + Math.sin(yaw) * ANVIL_OFFSET, z + Math.cos(yaw) * ANVIL_OFFSET];
}

export const insideAnvilDrop = (distance: number) => distance <= ANVIL_DROP.size;
