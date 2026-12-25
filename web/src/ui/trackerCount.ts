/** What a folded quest card still shows beside its title: how far the thing in hand has got. */
export type Count = { have: number; n: number };

/** The count the game puts at the end of a detail line ("The forest north of Hearthfen · 2/5"). One of one is no count worth a glance. */
export function lineCount(sub: string): Count | null {
  const m = /(?:^|· )(\d+)\/(\d+)$/.exec(sub);
  return m && +m[2] > 1 ? { have: +m[1], n: +m[2] } : null;
}

/** The one thing a card is still short of, first in its list, which is the one its title names. Nothing once all is in hand. */
export function needShort<T extends Count>(needs: T[]): T | null {
  return needs.find((i) => i.have < i.n) ?? null;
}

/** Past the compass's ends the objective is out of view: which way to turn, or null while its diamond is on the strip. */
export function compassTurn(bearing: number, span: number): "left" | "right" | null {
  return Math.abs(bearing) <= span / 2 ? null : bearing < 0 ? "left" : "right";
}
