export const GREY_MATRON_HP = 80;
export const GREY_MATRON_POUNCE = { tell: 0.9, color: 0xffb34d } as const;
export const GREY_MATRON_CHARGE = {
  name: "matron_charge", range: 5.4, tell: 1.05, active: 0.5, recover: 1.1,
  shape: 2, size: 5.4, width: 1.2, dmg: 18, lunge: 14, knock: 2,
  tellPose: "crouch", hitPose: "pounce", color: 0x72dfff, cooldown: 2.6,
} as const;

export const MATRON_FLANK_TIMEOUT = 2;
const FLANK_DISTANCE = 3.6;
export const MATRON_FLANK_TOLERANCE = 0.85;
type Point = { x: number; z: number };

export function isGreyMatron(kind: string, key: string, zone: string) {
  return kind === "wolf" && key === "w7" && zone === "over";
}

export function greyMatronPhase(hp: number, max: number) {
  return hp <= max / 2 ? 2 : 1;
}

export function matronFlankYaw(wolf: Point, player: Point & { yaw: number }) {
  const side = (wolf.x - player.x) * Math.cos(player.yaw) - (wolf.z - player.z) * Math.sin(player.yaw);
  return player.yaw + (side < 0 ? -1 : 1) * Math.PI / 2;
}

export function matronFlankPoint(player: Point, yaw: number) {
  return { x: player.x + FLANK_DISTANCE * Math.sin(yaw), z: player.z + FLANK_DISTANCE * Math.cos(yaw) };
}
