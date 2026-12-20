import type { DisciplineId } from "./disciplines.ts";
import { LEVEL_CAP } from "./progression.ts";
import { TITLE_IDS, UNMARKED } from "./renown.ts";
import type { Tree } from "./talents.ts";

export const approvedProgressionVocabulary = {
  status: "approved",
  classless: true,
  levelCap: LEVEL_CAP,
  trees: {
    combat: "Combat",
    magic: "Magic",
    mining: "Mining",
    crafting: "Crafting",
    building: "Building",
    survival: "Survival",
  },
} as const;

type TargetTree = keyof typeof approvedProgressionVocabulary.trees;

const talentTrees = {
  might: "combat", guard: "combat", ember: "magic", way: "survival",
} as const satisfies Record<Tree, TargetTree>;

const disciplineShelves = {
  melee: "combat", guard: "combat", ember: "magic", way: "survival", archer: "combat",
} as const satisfies Record<DisciplineId, TargetTree>;

const markTargets = {
  beast: "combat", grave: "combat", men: "combat", toys: "combat",
  hand: "combat", step: "survival", buried: "combat", warden: "combat",
  maker: "crafting", way: "survival", ember: "magic", trail: "survival", deadeye: "combat",
} as const satisfies Record<string, TargetTree>;

function mapUnits(targets: Readonly<Record<string, TargetTree>>, becomes: string) {
  return Object.entries(targets).map(([id, targetTree]) => ({ id, targetTree, becomes }));
}

export const proposedProgressionMapping = {
  status: "proposed",
  approvalRequiredFrom: "Charlie",
  talentTrees: mapUnits(talentTrees, "Fold into the target tree; no separate point track."),
  talents: mapUnits({
    edge: talentTrees.might, eye: talentTrees.might, exec: talentTrees.might,
    hardy: talentTrees.guard, bulwark: talentTrees.guard, riposte: talentTrees.guard,
    kindle: talentTrees.ember, breath: talentTrees.ember, wild: talentTrees.ember,
    fleet: talentTrees.way, feet: talentTrees.way, wind: talentTrees.way,
  }, "Ranked skill node; keep the existing Talent ID and invested ranks."),
  disciplineShelves: mapUnits(disciplineShelves, "Fold into the target tree, without its own progression track.").map((shelf) =>
    shelf.id === "archer" ? { ...shelf, becomes: "Keep the closed legacy shelf from granting a new unlock." } : shelf),
  techniques: mapUnits({
    bloodrush: disciplineShelves.melee, reaping: disciplineShelves.melee,
    shockguard: disciplineShelves.guard, laststand: disciplineShelves.guard,
    cinderstep: disciplineShelves.ember, kindled: disciplineShelves.ember,
    slipstream: disciplineShelves.way, glint: disciplineShelves.way,
  }, "Focusable Technique in the target tree; keep the existing ID, unlock requirements and focus."),
  marks: mapUnits(markTargets, "Keep as an evidence gate, with existing counts, ranks and passive effects."),
  titles: mapUnits(
    Object.fromEntries(Object.entries(markTargets).filter(([id]) => TITLE_IDS.includes(id))),
    "Keep the cosmetic epithet family derived from its Mark, not a purchased node.",
  ),
  defaultTitle: { label: UNMARKED, becomes: "Keep the default when no Mark has earned a title." },
  respec: {
    scope: "all-trees",
    proposedCurrency: "Crowns",
    becomes: "One reset action for the unified trees, not another progression track. Cost and refunds are undecided.",
  },
} as const;
