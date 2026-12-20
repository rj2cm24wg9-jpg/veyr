export const WARD_PULSE = {
  name: "ward-pulse", range: 3.6, tell: 1.4, active: 0.25, recover: 1.2,
  shape: 0, size: 3.7, dmg: 42, knock: 3.2,
  tellPose: "charge", hitPose: "heavy", color: 0xd6acff, cooldown: 2,
} as const;

export function naveAttackAllowed(kind: string, key: string, attack: string, hpFraction: number): boolean {
  const warding = kind === "undead_knight" && (key === "ck3" || key === "ck4") && hpFraction <= 0.5;
  if (attack === WARD_PULSE.name) return warding;
  if (attack === "cleave") return !warding;
  return true;
}

export const insideWardPulse = (distance: number): boolean => distance < WARD_PULSE.size;
