/**
 * Disciplines: how a character's growth is organised. There are still no classes. A Discipline is a
 * shelf, not a lock: it groups the Talents a character buys with level points and the Techniques the
 * March opens to them.
 *
 * A Technique is never bought with points. It opens when two things are true:
 *   - the character's level makes them eligible, and
 *   - a Mark proves they already fight that way (see data/marks.ts).
 * Every open Technique is owned for good. Only a few can be held in focus at once (FOCUS_LEVELS), and
 * focus can be changed whenever no fight is on, so the choice is what kind of fighter to be today.
 *
 * Kept with the codex, per character, exactly as Talents and Marks are. A codex saved before
 * Techniques existed has no focus and simply starts choosing.
 */
import { MARKS, RANK_NAMES, markRank, type MarkCtx } from "./marks.ts";
import type { Tree } from "./talents.ts";

export type DisciplineId = "melee" | "guard" | "ember" | "way" | "archer";

export type Discipline = {
  name: string;
  sub: string;
  /** the Talent tree shelved under this Discipline (ranks carry over one for one) */
  tree?: Tree;
  /** false while the Discipline has nothing to teach yet */
  open: boolean;
};

export const DISCIPLINES: Record<DisciplineId, Discipline> = {
  melee: { name: "Melee", sub: "Blade, axe and maul: finish what you start", tree: "might", open: true },
  guard: { name: "Guard", sub: "Shield, parry and the refusal to fall", tree: "guard", open: true },
  ember: { name: "Ember", sub: "The breath that burns", tree: "ember", open: true },
  way: { name: "Wayfarer", sub: "Lungs, legs and a good eye for the land", tree: "way", open: true },
  archer: { name: "Archer", sub: "Bow and patience: the foe never reaches you", open: true },
};

export const DISCIPLINE_ORDER: DisciplineId[] = ["melee", "guard", "ember", "way", "archer"];

export type TechniqueId = "bloodrush" | "reaping" | "shockguard" | "laststand" | "cinderstep" | "kindled" | "slipstream" | "glint" | "steadydraw" | "quicknock";

export type Technique = {
  id: TechniqueId;
  discipline: DisciplineId;
  name: string;
  /** level that makes a character eligible */
  level: number;
  /** the Mark, and the rank of it, that proves the habit */
  mark: string;
  rank: number;
  /** what it does, in the player's words */
  text: string;
};

/** The numbers each Technique plays by. systems/techniques.ts and the texts below read the same ones. */
export const TECH = {
  /** seconds a kill keeps the next blow a certain critical */
  rushWindow: 5,
  /** how much wider, and how much longer, the third light blow sweeps */
  reapArc: 1.5,
  reapReach: 0.4,
  /** metres around a parry in which every foe reels, and for how long */
  shockRadius: 3,
  shockStagger: 0.9,
  /** seconds between Last Stands, and seconds of safety it buys */
  standCooldown: 180,
  standSafe: 1.5,
  /** metres and base fire damage of the cinders a roll leaves */
  cinderRadius: 2.5,
  cinderDamage: 10,
  /** seconds a cast keeps the weapon kindled; metres and share of Ember damage of its burst */
  kindleWindow: 6,
  kindleRadius: 2.2,
  kindleShare: 0.6,
  /** seconds and speed of the run a clean roll gives */
  slipWindow: 2.5,
  slipSpeed: 1.2,
  /** metres at which unfound caches and rune stones show on the minimap */
  glintRange: 45,
  /** metres further, and how much harder, a full draw carries with Steady Draw */
  drawReach: 4,
  drawDmg: 1.25,
  /** seconds a clean roll keeps the next arrow a certain critical (Quick Nock) */
  nockWindow: 3,
} as const;

export const TECHNIQUES: Technique[] = [
  { id: "bloodrush", discipline: "melee", name: "Bloodrush", level: 5, mark: "beast", rank: 1, text: `A kill makes your next blow within ${TECH.rushWindow} seconds a certain critical.` },
  { id: "reaping", discipline: "melee", name: "Reaping Arc", level: 12, mark: "warden", rank: 1, text: "The third blow of a light chain sweeps half as wide again and reaches further, catching everything around you." },
  { id: "shockguard", discipline: "guard", name: "Shockguard", level: 6, mark: "hand", rank: 1, text: `A parry staggers every foe within ${TECH.shockRadius} metres, not only the one you turned.` },
  { id: "laststand", discipline: "guard", name: "Last Stand", level: 10, mark: "buried", rank: 2, text: `A blow that would kill you leaves you on one health and untouchable for a moment. Once every ${TECH.standCooldown / 60} minutes.` },
  { id: "cinderstep", discipline: "ember", name: "Cinder Step", level: 8, mark: "ember", rank: 1, text: `Rolling through an attack scatters cinders that burn every foe within ${TECH.cinderRadius} metres.` },
  { id: "kindled", discipline: "ember", name: "Kindled Blade", level: 14, mark: "ember", rank: 2, text: `Casting Ember kindles your weapon for ${TECH.kindleWindow} seconds: the next blow that lands bursts into fire around the foe.` },
  { id: "slipstream", discipline: "way", name: "Slipstream", level: 6, mark: "step", rank: 1, text: "Rolling through an attack gives the roll's stamina back and a short burst of speed." },
  { id: "steadydraw", discipline: "archer", name: "Steady Draw", level: 8, mark: "deadeye", rank: 1, text: `A full draw carries ${TECH.drawReach} metres further and lands ${Math.round((TECH.drawDmg - 1) * 100)}% harder.` },
  { id: "quicknock", discipline: "archer", name: "Quick Nock", level: 14, mark: "deadeye", rank: 2, text: `Rolling through an attack readies your next arrow: loosed within ${TECH.nockWindow} seconds, it is a certain critical.` },
  { id: "glint", discipline: "way", name: "Seeker's Eye", level: 9, mark: "trail", rank: 1, text: `Hidden caches and unread rune stones within ${TECH.glintRange} metres show on the minimap.` },
];

const BY_ID = new Map(TECHNIQUES.map((t) => [t.id as string, t]));
export const technique = (id: string): Technique | undefined => BY_ID.get(id);

/** Levels at which a focus slot opens. The March's cap decides how many of them a character can reach. */
export const FOCUS_LEVELS = [1, 20, 26, 40, 50, 60];
export const focusSlots = (level: number) => FOCUS_LEVELS.filter((l) => level >= l).length;

function markOf(t: Technique) {
  const m = MARKS.find((x) => x.id === t.mark);
  if (!m) throw new Error(`disciplines: technique ${t.id} names no mark (${t.mark})`);
  return m;
}

/** Whether the March has opened a Technique to this character. */
export function techniqueOpen(t: Technique, level: number, x: MarkCtx): boolean {
  if (level < t.level) return false;
  const m = markOf(t);
  return markRank(m, m.count(x)) >= t.rank;
}

/** What still stands between a character and a Technique, in words; "" once it is open. */
export function techniqueNeeds(t: Technique, level: number, x: MarkCtx): string {
  const m = markOf(t);
  const have = m.count(x);
  const parts: string[] = [];
  if (level < t.level) parts.push(`Level ${t.level}`);
  if (markRank(m, have) < t.rank) parts.push(`${m.name} ${RANK_NAMES[t.rank]} (${Math.min(have, m.at[t.rank - 1])}/${m.at[t.rank - 1]})`);
  return parts.join(" · ");
}

export const openTechniques = (level: number, x: MarkCtx): TechniqueId[] => TECHNIQUES.filter((t) => techniqueOpen(t, level, x)).map((t) => t.id);

/** A focus list that holds only open Techniques, each once, and no more than the level's slots. */
export function cleanFocus(focus: readonly string[] | undefined, level: number, x: MarkCtx): TechniqueId[] {
  const open = new Set<string>(openTechniques(level, x));
  const out: TechniqueId[] = [];
  for (const id of focus ?? []) {
    if (out.length >= focusSlots(level)) break;
    if (open.has(id) && !out.includes(id as TechniqueId)) out.push(id as TechniqueId);
  }
  return out;
}

/**
 * Put a Technique in focus, or take it out. Returns the same list when nothing can change: the
 * Technique is not open, or every slot is full (take one out first: a choice is not made by accident).
 */
export function toggleFocus(focus: readonly TechniqueId[], id: string, level: number, x: MarkCtx): readonly TechniqueId[] {
  const t = technique(id);
  if (!t) return focus;
  if (focus.includes(t.id)) return focus.filter((f) => f !== t.id);
  if (!techniqueOpen(t, level, x) || focus.length >= focusSlots(level)) return focus;
  return [...focus, t.id];
}

export type TechniqueView = { id: string; name: string; text: string; open: boolean; focused: boolean; needs: string };
export type DisciplineView = { id: DisciplineId; name: string; sub: string; open: boolean; techniques: TechniqueView[] };
export type DisciplinesView = { slots: number; used: number; nextSlot: number; list: DisciplineView[] };

export function disciplinesView(level: number, x: MarkCtx, focus: readonly string[]): DisciplinesView {
  return {
    slots: focusSlots(level),
    used: focus.length,
    nextSlot: FOCUS_LEVELS.find((l) => l > level) ?? 0,
    list: DISCIPLINE_ORDER.map((id) => ({
      id,
      name: DISCIPLINES[id].name,
      sub: DISCIPLINES[id].sub,
      open: DISCIPLINES[id].open,
      techniques: TECHNIQUES.filter((t) => t.discipline === id).map((t) => ({
        id: t.id,
        name: t.name,
        text: t.text,
        open: techniqueOpen(t, level, x),
        focused: focus.includes(t.id),
        needs: techniqueNeeds(t, level, x),
      })),
    })),
  };
}
