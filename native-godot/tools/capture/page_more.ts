import { beasts } from "./page_beasts.ts";
import { hero } from "./page_hero.ts";
import type { Maker } from "./page.ts";
export async function more(book: Map<string, Maker>) {
  beasts(book);
  await hero(book);
}
