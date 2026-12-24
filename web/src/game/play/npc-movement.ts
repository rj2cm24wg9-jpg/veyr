export function npcMoveSpeed(def: { speed?: number; runSpeed?: number }, distance: number, goHome: boolean): number {
  return def.runSpeed && distance > (goHome ? 10 : 14) ? def.runSpeed : def.speed ?? 1.35;
}

/**
 * Held up on the way to a stop: far from any player they are put down at it. Not when they are beside it already:
 * something stands there, they would be pushed straight off again and never go on.
 */
export const skipsAhead = (distance: number, toPlayer: number) => toPlayer > 14 && distance > 1.5;
