/**
 * Hover title for a character slot on the select screen.
 * Names the slot, then occupied or empty. An occupied slot adds the
 * character name and level when those are present. The card's visible
 * lines stay as they are. This is the tooltip only.
 */
export function saveSlotTitle(
  index: number,
  character: { name?: string | null; level?: number | null } | null | undefined,
): string {
  const n = Number.isFinite(index) ? Math.trunc(index) : 0;
  const slot = `Slot ${n}`;
  const name = typeof character?.name === "string" ? character.name.trim() : "";
  const raw = character?.level;
  const hasLevel = typeof raw === "number" && Number.isFinite(raw) && raw >= 0;
  if (!name && !hasLevel) return `${slot} — empty`;
  let title = `${slot} — occupied`;
  if (name) title += `, ${name}`;
  if (hasLevel) title += `, level ${Math.trunc(raw)}`;
  return title;
}
