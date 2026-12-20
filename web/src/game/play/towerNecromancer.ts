export const TOWER_RITUAL = {
  name: "tower_ritual", range: 8.5, tell: 2.2, active: 0.35, recover: 1.3,
  shape: 0, size: 7.5, dmg: 44, lunge: 0, knock: 2.5,
  tellPose: "cast", hitPose: "cast", color: 0xc58aff, cooldown: 2.8,
} as const;

export const TOWER_RITUAL_INTERRUPT_STAGGER = 1.35;

export function isTowerNecromancer(kind: string, key: string) {
  return kind === "necromancer" && key === "wn1";
}

export function towerNecromancerCanUse(attack: string, hp: number, maxHp: number) {
  return (attack === TOWER_RITUAL.name) === (hp <= maxHp / 2);
}

export function interruptsTowerRitual(state: string, attack: string | undefined, heavy: boolean, dealt: number) {
  return state === "tell" && attack === TOWER_RITUAL.name && heavy && dealt > 0;
}
