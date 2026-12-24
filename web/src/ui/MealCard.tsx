import type { MealHud } from "../game/world/camp-meal";
import { useFold } from "./useFold";
import "./meal-card.css";

const ORDER = ["meat", "wood", "light", "cook", "eat"] as const;

/** The first hot meal, one step at a time (game/systems/meal-loop.ts). */
export function MealCard({ meal }: { meal: MealHud }) {
  const { phone, open, toggle } = useFold(meal.stage === "done" ? null : meal.title);
  // eaten: the toast has said so, and what comes next (the night, the first dawn) has the screen to itself
  if (meal.stage === "done") return null;
  const at = ORDER.indexOf(meal.stage);
  const away = meal.away !== null && meal.away > 2 ? `${meal.away} m` : "";
  return (
    <div className={`vm-meal${open ? "" : " is-folded"}`} role="status">
      {phone && <button type="button" className="vm-fold" aria-expanded={open} aria-label={`${meal.title}. ${open ? "Hide" : "Show"} the details`} onClick={toggle} />}
      <div className="vm-meal-kicker">Supper{away && ` · ${away}`}</div>
      <div className="vm-meal-title">{meal.title}</div>
      {!open && away && <div className="vm-meal-away">{away}</div>}
      <div className="vm-meal-sub">{meal.sub}</div>
      <div className="vm-meal-steps" aria-hidden="true">{ORDER.map((s, i) => <i key={s} className={i < at ? "on" : i === at ? "now" : ""} />)}</div>
    </div>
  );
}
