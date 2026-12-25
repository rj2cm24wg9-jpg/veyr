import type { MealHud } from "../game/world/camp-meal";
import { usePad } from "../input/usePad";
import { useFold } from "./useFold";
import { MEAL_STEPS, mealAwayText, mealPipClass, mealStepIndex, mealStepKicker, mealStepStatus } from "./mealStep";
import { mealPadGuide } from "./mealPadGuide";
import { actionLabel } from "./PadGlyph";
import "./meal-card.css";

/** The first hot meal, one step at a time (game/systems/meal-loop.ts). */
export function MealCard({ meal }: { meal: MealHud }) {
  const { phone, open, toggle } = useFold(meal.stage === "done" ? null : meal.title);
  const pad = usePad();
  // eaten: the toast has said so, and what comes next (the night, the first dawn) has the screen to itself
  if (meal.stage === "done") return null;
  const at = mealStepIndex(meal.stage);
  const away = mealAwayText(meal.away);
  const guide = pad ? mealPadGuide(meal.stage, {
    attack: actionLabel("attack"),
    interact: actionLabel("interact"),
    craft: actionLabel("craft"),
    bag: actionLabel("bag"),
  }) : "";
  return (
    <div className={`vm-meal${open ? "" : " is-folded"}`} role="status" aria-label={mealStepStatus(meal.stage, away, meal.title, meal.sub)}>
      {phone && <button type="button" className="vm-fold" aria-expanded={open} aria-label={`${meal.title}. ${open ? "Hide" : "Show"} the details`} onClick={toggle} />}
      <div className="vm-meal-kicker">{mealStepKicker(meal.stage, away)}</div>
      <div className="vm-meal-title">{meal.title}</div>
      {!open && away && <div className="vm-meal-away">{away}</div>}
      <div className="vm-meal-sub">{meal.sub}</div>
      {guide && <div className="vm-meal-sub">{guide}</div>}
      <div className="vm-meal-steps" aria-hidden="true">{MEAL_STEPS.map((s, i) => <i key={s} className={mealPipClass(i, at)} />)}</div>
    </div>
  );
}
