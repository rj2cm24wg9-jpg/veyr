import type { MealHud } from "../game/world/camp-meal";
import { useFold } from "./useFold";
import { MEAL_STEPS, mealAwayText, mealPipClass, mealStepIndex, mealStepKicker, mealStepStatus } from "./mealStep";
import { mealFoldTitle } from "./mealFoldTitle";
import "./meal-card.css";

/** The first hot meal, one step at a time (game/systems/meal-loop.ts). */
export function MealCard({ meal }: { meal: MealHud }) {
  const { phone, open, toggle } = useFold(meal.stage === "done" ? null : meal.title);
  // eaten: the toast has said so, and what comes next (the night, the first dawn) has the screen to itself
  if (meal.stage === "done") return null;
  const at = mealStepIndex(meal.stage);
  const away = mealAwayText(meal.away);
  const foldTitle = mealFoldTitle(meal.title, open);
  return (
    <div className={`vm-meal${open ? "" : " is-folded"}`} role="status" aria-label={mealStepStatus(meal.stage, away, meal.title, meal.sub)}>
      {phone && <button type="button" className="vm-fold" aria-expanded={open} title={foldTitle} aria-label={foldTitle} onClick={toggle} />}
      <div className="vm-meal-kicker">{mealStepKicker(meal.stage, away)}</div>
      <div className="vm-meal-title">{meal.title}</div>
      {!open && away && <div className="vm-meal-away">{away}</div>}
      <div className="vm-meal-sub">{meal.sub}</div>
      <div className="vm-meal-steps" aria-hidden="true">{MEAL_STEPS.map((s, i) => <i key={s} className={mealPipClass(i, at)} />)}</div>
    </div>
  );
}
