import type { MealHud } from "../game/world/camp-meal";
import "./meal-card.css";

const ORDER = ["meat", "wood", "light", "cook", "eat"] as const;

/** The first hot meal, one step at a time (game/systems/meal-loop.ts). */
export function MealCard({ meal }: { meal: MealHud }) {
  // eaten: the toast has said so, and what comes next (the night, the first dawn) has the screen to itself
  if (meal.stage === "done") return null;
  const at = ORDER.indexOf(meal.stage);
  return (
    <div className="vm-meal" role="status">
      <div className="vm-meal-kicker">Supper{meal.away !== null && meal.away > 2 ? ` · ${meal.away} m` : ""}</div>
      <div className="vm-meal-title">{meal.title}</div>
      <div className="vm-meal-sub">{meal.sub}</div>
      <div className="vm-meal-steps" aria-hidden="true">{ORDER.map((s, i) => <i key={s} className={i < at ? "on" : i === at ? "now" : ""} />)}</div>
    </div>
  );
}
