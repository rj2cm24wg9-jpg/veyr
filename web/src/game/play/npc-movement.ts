export function npcMoveSpeed(def: { speed?: number; runSpeed?: number }, distance: number, goHome: boolean): number {
  return def.runSpeed && distance > (goHome ? 10 : 14) ? def.runSpeed : def.speed ?? 1.35;
}
