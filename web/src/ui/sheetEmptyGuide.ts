/**
 * Words under an empty Quests, Marks, or Finds list on the design sheet.
 * A list that already has rows returns nothing: those rows are the guide.
 * Zero, a negative, or a non-finite count is empty. Any other name is not
 * one of these lists.
 */
export function sheetEmptyGuide(list: string, count: number): string {
  if (Number.isFinite(count) && count > 0) return "";
  switch (list.trim()) {
    case "Quests":
      return "No open quests. People in towns have work; talk to them.";
    case "Marks":
      return "No marks yet. What you do, often enough, leaves one.";
    case "Finds":
      return "No finds yet. Caches and stones wait off the roads.";
    default:
      return "";
  }
}
