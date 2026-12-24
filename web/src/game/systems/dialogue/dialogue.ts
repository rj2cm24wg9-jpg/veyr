// NPC-03: branching conversations. A graph per NPC: nodes of lines, the player's replies as choices, and
// conditions on what the player has done (quests, flags, kills, what they carry, the hour, what was said before).
//
// Pure: Game.ts supplies a DialogueCtx (what the world knows) and acts on the effects a node or choice returns.
// Data lives in data/dialogues.ts; dialogue.test.ts walks every graph so a broken link cannot ship.

export type Cond = {
  /** a story flag (character or world) is set / not set */
  flag?: string;
  notFlag?: string;
  /** a dialogue memory (set by an effect) is set / not set */
  said?: string;
  notSaid?: string;
  questDone?: string;
  questActive?: string;
  notQuest?: string;
  /** true: only at night; false: only by day */
  night?: boolean;
  /** carries at least n of an item */
  has?: [string, number];
  /** has killed at least n of any of these kinds */
  killed?: [string[], number];
  level?: number;
  /** every one of these */
  all?: Cond[];
  /** any one of these */
  any?: Cond[];
};

export type Effect = {
  /** remember something (a dialogue memory; persists with the character) */
  remember?: string[];
  /** things handed over, once: guard with a memory, the engine refuses to repeat a gift it has given */
  give?: [string, number][];
  take?: [string, number][];
  /** a line said on the HUD, not in the talk box */
  note?: string;
};

export type Choice = { text: string; to: string | null; if?: Cond; effect?: Effect };
export type DNode = {
  /** what the NPC says; one of `pick` is chosen instead when given (randomised ambient talk) */
  lines: string[];
  pick?: string[];
  choices?: Choice[];
  /** VOICE-03: the talk rests here, so every open topic of the graph may be raised (offered before the last reply) */
  hub?: true;
  effect?: Effect;
};
export type Graph = {
  npc: string;
  /** the first entry whose condition holds starts the conversation */
  start: { if?: Cond; to: string }[];
  nodes: Record<string, DNode>;
  /** things the player may bring up wherever the talk rests; each closes behind itself with a memory */
  topics?: Choice[];
};

export type DialogueCtx = {
  flag: (f: string) => boolean;
  said: (m: string) => boolean;
  questDone: (id: string) => boolean;
  questActive: (id: string) => boolean;
  night: boolean;
  count: (item: string) => number;
  kills: (kind: string) => number;
  level: number;
};

export function holds(c: Cond | undefined, x: DialogueCtx): boolean {
  if (!c) return true;
  if (c.flag !== undefined && !x.flag(c.flag)) return false;
  if (c.notFlag !== undefined && x.flag(c.notFlag)) return false;
  if (c.said !== undefined && !x.said(c.said)) return false;
  if (c.notSaid !== undefined && x.said(c.notSaid)) return false;
  if (c.questDone !== undefined && !x.questDone(c.questDone)) return false;
  if (c.questActive !== undefined && !x.questActive(c.questActive)) return false;
  if (c.notQuest !== undefined && (x.questActive(c.notQuest) || x.questDone(c.notQuest))) return false;
  if (c.night !== undefined && c.night !== x.night) return false;
  if (c.has && x.count(c.has[0]) < c.has[1]) return false;
  if (c.killed && c.killed[0].reduce((n, k) => n + x.kills(k), 0) < c.killed[1]) return false;
  if (c.level !== undefined && x.level < c.level) return false;
  if (c.all && !c.all.every((a) => holds(a, x))) return false;
  if (c.any && !c.any.some((a) => holds(a, x))) return false;
  return true;
}

export function startOf(g: Graph, x: DialogueCtx): string | null {
  for (const s of g.start) if (holds(s.if, x) && g.nodes[s.to]) return s.to;
  return null;
}

/** Every reply a node could offer, in the order shown: its own, with the graph's topics ahead of the last (which is how one leaves). */
export function repliesOf(g: Graph, n: DNode): Choice[] {
  const own = n.choices ?? [];
  return n.hub && g.topics?.length ? [...own.slice(0, -1), ...g.topics, ...own.slice(-1)] : own;
}

export type Shown = { id: string; lines: string[]; choices: { i: number; text: string }[]; effect?: Effect };

/** What a node says and which replies the player has, given what they have done. */
export function show(g: Graph, id: string, x: DialogueCtx, rand: () => number = Math.random): Shown | null {
  const n = g.nodes[id];
  if (!n) return null;
  const lines = n.pick?.length ? [...n.lines, n.pick[Math.floor(rand() * n.pick.length) % n.pick.length]] : [...n.lines];
  const choices = repliesOf(g, n).map((c, i) => ({ c, i })).filter(({ c }) => holds(c.if, x)).map(({ c, i }) => ({ i, text: c.text }));
  return { id, lines, choices, effect: n.effect };
}

/** The player picks reply `i` of node `id`: where the talk goes next (null: it ends) and what the reply does. */
export function choose(g: Graph, id: string, i: number, x: DialogueCtx): { to: string | null; effect?: Effect } | null {
  const n = g.nodes[id];
  const c = n && repliesOf(g, n)[i];
  if (!c || !holds(c.if, x)) return null;
  return { to: c.to, effect: c.effect };
}

/** Every link in a graph leads to a node that exists; returns the problems (empty when sound). */
export function lint(g: Graph): string[] {
  const out: string[] = [];
  for (const s of g.start) if (!g.nodes[s.to]) out.push(`${g.npc}: start -> missing ${s.to}`);
  if (!g.start.length || g.start[g.start.length - 1].if) out.push(`${g.npc}: the last start entry must have no condition (a fallback)`);
  if (g.topics?.length && !Object.values(g.nodes).some((n) => n.hub)) out.push(`${g.npc}: topics and nowhere to raise them`);
  for (const c of g.topics ?? []) if (!c.if) out.push(`${g.npc}: the topic "${c.text}" never closes`);
  const reach = new Set<string>(g.start.map((s) => s.to));
  for (const [id, n] of Object.entries(g.nodes)) {
    if (!n.lines.length && !n.pick?.length) out.push(`${g.npc}.${id}: says nothing`);
    if (n.hub && !n.choices?.length) out.push(`${g.npc}.${id}: a resting place needs a way to leave`);
    for (const c of repliesOf(g, n)) {
      if (c.to !== null && !g.nodes[c.to]) out.push(`${g.npc}.${id}: "${c.text}" -> missing ${c.to}`);
      if (c.to) reach.add(c.to);
    }
    if (n.choices?.length && !n.choices.some((c) => !c.if)) out.push(`${g.npc}.${id}: every reply is conditional; one must always be open`);
    const gifts = [n.effect, ...repliesOf(g, n).map((c) => c.effect)].filter((e) => e?.give?.length);
    for (const e of gifts) if (!e!.remember?.length) out.push(`${g.npc}.${id}: a gift without a memory could be taken twice`);
  }
  for (const id of Object.keys(g.nodes)) if (!reach.has(id)) out.push(`${g.npc}.${id}: unreachable`);
  return out;
}
