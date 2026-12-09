export const HOME = { id: "homestead", zone: "over", x: 16, z: -43, name: "Homestead Waystone" } as const;

export function mayRecall(combatSeconds: number, pursued: boolean, bossActive: boolean): boolean {
  return combatSeconds <= 0 && !pursued && !bossActive;
}
