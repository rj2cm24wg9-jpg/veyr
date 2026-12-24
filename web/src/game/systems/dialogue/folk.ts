/**
 * VOICE-03: a person's own words, one file each (data/folk/): how they greet a stranger, what you may talk about, what
 * they notice about you, what they say about the weather, what they call after you. This module folds those files into
 * what the game already reads (conversations, remarks, boss news, greetings), so a new person is one new file.
 *
 * Pure: runs under node --test (folk.test.ts).
 */
import { holds, type Choice, type Cond, type DNode, type DialogueCtx, type Graph } from "./dialogue.ts";
import type { RemarkKind } from "../../play/npc-dialogue.ts";

export type HailTime = "day" | "morning" | "noon" | "evening";

/** Something about you they have a word for. Said once, ever. */
export interface Notice {
  /** kept in the player's journal as `saw_<person>_<id>`: never reuse one for different words */
  id: string;
  if: Cond;
  line: string;
}

export interface Folk {
  /** as in play/npcs.ts */
  id: string;
  /** the first time you ever speak to them, before anything else */
  first?: readonly string[];
  /** a conversation of their own; left out by people who already have one in data/dialogues.ts, which this adds to */
  start?: Graph["start"];
  nodes?: Record<string, DNode>;
  topics?: Choice[];
  /** the hour, the weather and your wounds, in their own words (else the common ones, play/npc-dialogue.ts) */
  remarks?: Partial<Record<RemarkKind, readonly string[]>>;
  /** what they say when a boss falls, by flag (else the common ones, data/npc-reactions.ts) */
  news?: Readonly<Record<string, string>>;
  notices?: readonly Notice[];
  /** now and then, as you walk away */
  byes?: readonly string[];
  /** called out as you come by, besides the plain greetings they already have (play/village-life.ts) */
  hails?: Partial<Record<HailTime, readonly string[]>>;
}

/** Their conversation: a new one, or the one they had with these nodes and topics added. Null when they have neither. */
export function graphOf(f: Folk, had?: Graph): Graph | null {
  if (!had) return f.start ? { npc: f.id, start: f.start, nodes: f.nodes ?? {}, topics: f.topics } : null;
  if (f.start) throw new Error(`${f.id} already has a conversation in data/dialogues.ts: add to it, do not start another`);
  for (const id of Object.keys(f.nodes ?? {})) if (had.nodes[id]) throw new Error(`${f.id}: the node "${id}" is already in data/dialogues.ts`);
  return { ...had, nodes: { ...had.nodes, ...f.nodes }, topics: [...(had.topics ?? []), ...(f.topics ?? [])] };
}

/** Every conversation there is: the ones given, with everybody's own file folded in. */
export function withFolk(graphs: Record<string, Graph>, folk: Readonly<Record<string, Folk>>): Record<string, Graph> {
  const out = { ...graphs };
  for (const f of Object.values(folk)) {
    const g = graphOf(f, graphs[f.id]);
    if (g) out[f.id] = g;
  }
  return out;
}

/** The memory that says this character knew everybody before they had first words to say: nobody greets an old friend as a stranger. */
export const KNOWN = "met_all";

export interface Opening {
  lines: readonly string[];
  /** to be remembered once it has been said */
  mem: string;
}

/** What they say to somebody they have never met; null once they have. */
export function meeting(f: Folk | undefined, x: DialogueCtx): Opening | null {
  const mem = `met_${f?.id}`;
  return f?.first?.length && !x.said(mem) && !x.said(KNOWN) ? { lines: f.first, mem } : null;
}

/** The first thing about you they have not yet remarked on, if there is one. */
export function noticing(f: Folk | undefined, x: DialogueCtx): Opening | null {
  for (const n of f?.notices ?? []) {
    const mem = `saw_${f!.id}_${n.id}`;
    if (!x.said(mem) && holds(n.if, x)) return { lines: [n.line], mem };
  }
  return null;
}

/** What people can see for themselves, for the conditions in data/folk. */
export interface Facts {
  falls: number;
  /** days since this character was last played */
  away: number;
  /** wearing no armour */
  bare: boolean;
  /** nothing in the hand */
  unarmed: boolean;
  /** a stone knife, hatchet or pick in the hand */
  stone: boolean;
  /** friends are here too */
  party: boolean;
  /** has a bed of their own */
  home: boolean;
  /** a night has passed since this was remembered */
  after: (mem: string) => boolean;
}

/** "falls:3", "away:7", "after:goat_done", "bare" ...; undefined when `flag` is not one of these, and so is a story flag. */
export function factOf(flag: string, x: Facts): boolean | undefined {
  const [name, n] = flag.split(":");
  switch (name) {
    case "falls":
    case "away":
      return x[name] >= Number(n);
    case "after":
      return x.after(n);
    case "bare":
    case "unarmed":
    case "stone":
    case "party":
    case "home":
      return x[name];
  }
  return undefined;
}

/** Everything a person can say, once each, with where it is said: the voice pipeline and the tests read this (tools/voice). */
export function linesOf(f: Folk): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  const add = (where: string, lines: readonly string[] | undefined) => lines?.forEach((text) => out.push({ where, text }));
  add("first", f.first);
  for (const [id, n] of Object.entries(f.nodes ?? {})) {
    add(`node ${id}`, n.lines);
    add(`node ${id}`, n.pick);
  }
  for (const [k, set] of Object.entries(f.remarks ?? {})) add(`remark ${k}`, set);
  for (const [k, line] of Object.entries(f.news ?? {})) add(`news ${k}`, [line]);
  for (const n of f.notices ?? []) add(`notice ${n.id}`, [n.line]);
  add("bye", f.byes);
  for (const [k, set] of Object.entries(f.hails ?? {})) add(`hail ${k}`, set);
  return out;
}
