/**
 * Words on a finished quest in the Journal. The Done heading groups the
 * list; once it scrolls away, a row was only a dim name, and a finished
 * main-road quest dropped the gold line with nothing written in its place.
 * The empty list already says where to find work, so this does not repeat that.
 */
export function finishedQuestMark(quest: { main: boolean; shared: boolean }): string {
  if (quest.main) return "Main road · Done";
  if (quest.shared) return "Party mission · Done";
  return "Side work · Done";
}
