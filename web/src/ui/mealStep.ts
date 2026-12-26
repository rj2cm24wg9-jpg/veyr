/** The first supper, in the order the card's pips draw. Eaten ("done") is not a step. */
export const MEAL_STEPS = ["meat", "wood", "light", "cook", "eat"] as const;

/** Index of the step in hand. -1 when the stage is not one of the five. */
export function mealStepIndex(stage: string): number {
  return (MEAL_STEPS as readonly string[]).indexOf(stage);
}

/** Distance already shown on the card. Blank at two metres or closer, and when there is no reading. */
export function mealAwayText(away: number | null): string {
  return away !== null && away > 2 ? `${away} m` : "";
}

/** "Supper · Step N of 5". A distance the card is already showing stays on the end. */
export function mealStepKicker(stage: string, away = ""): string {
  const at = mealStepIndex(stage);
  const step = at >= 0 ? `Step ${at + 1} of ${MEAL_STEPS.length}` : "";
  return ["Supper", step, away].filter(Boolean).join(" · ");
}

/** What the status says: the same kicker the eye reads, then the task on the card. */
export function mealStepStatus(stage: string, away: string, title: string, sub: string): string {
  return [mealStepKicker(stage, away), title, sub].filter(Boolean).join(". ");
}

/** Pip paint: steps already done, the one in hand, and the ones still ahead. */
export function mealPipClass(index: number, at: number): "on" | "now" | "" {
  return index < at ? "on" : index === at ? "now" : "";
}
