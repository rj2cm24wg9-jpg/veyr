/**
 * The recipe book, in the manner of a sandbox crafting game: a recipe (or a building piece) stays out of
 * sight until every one of its ingredients has been in hand, in the bag or in a homestead chest. Once
 * seen it is written into the codex (codex.rc) and stays listed, greyed out if the stock runs low.
 * Nothing here gates crafting: the realm and the homestead still check materials, stations and levels.
 */
import type { Codex } from "../data/codex.ts";

export type Learnable = { key: string; needs: readonly string[] };

/** Codex keys for building pieces, so they share the list with recipes without clashing. */
export const pieceKey = (kind: string) => "piece:" + kind;

/** Record every entry whose ingredients are all in hand; returns the keys learnt just now. */
export function learn(codex: Codex, entries: Iterable<Learnable>, has: (id: string) => boolean): string[] {
  const known = new Set(codex.rc ?? []);
  const fresh: string[] = [];
  for (const e of entries) {
    if (known.has(e.key) || !e.needs.length || !e.needs.every(has)) continue;
    known.add(e.key);
    fresh.push(e.key);
  }
  if (fresh.length) codex.rc = [...known];
  return fresh;
}

/** Whether an entry is in the book: learnt before, or needing nothing at all. */
export function known(codex: Codex, e: Learnable): boolean {
  return !e.needs.length || !!codex.rc?.includes(e.key);
}

/** A line for what was just learnt: one name, or a count. */
export function learntLine(names: string[]): string | null {
  if (!names.length) return null;
  if (names.length === 1) return `New recipe: ${names[0]}.`;
  if (names.length <= 3) return `New recipes: ${names.join(", ")}.`;
  return `${names.length} new recipes in your crafting book.`;
}
