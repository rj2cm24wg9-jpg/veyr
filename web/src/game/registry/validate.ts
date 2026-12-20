type Tool = "pick" | "axe";
type Gate = { tool: Tool; tier: number; equipped?: boolean };
type Item = { id: string; tier: number; moveset: string; family: string; slot: string };
type Recipe = { id: string; out: string; station: string; inputs: readonly { id: string }[] };
type Source = { id: string; drops: readonly string[]; inputs?: readonly (readonly string[])[]; gate?: Gate };

export type Registry = {
  items: readonly Item[];
  recipes: readonly Recipe[];
  stations: readonly string[];
  sources: readonly Source[];
  virtualItems?: readonly string[];
};

export function validateRegistry({ items, recipes, stations, sources, virtualItems = [] }: Registry): string[] {
  const problems = new Set<string>();
  function index(kind: string, ids: readonly string[]) {
    const seen = new Set<string>();
    for (const id of ids) {
      if (!id.trim()) problems.add(`${kind}: empty ID`);
      if (seen.has(id)) problems.add(`${kind}: duplicate ID ${id}`);
      seen.add(id);
    }
    return seen;
  }
  const itemIds = index("item", items.map((item) => item.id));
  const stationIds = index("station", stations);
  index("recipe", recipes.map((recipe) => recipe.id));
  index("source", sources.map((source) => source.id));
  const requireItem = (where: string, id: string) => {
    if (!itemIds.has(id)) problems.add(`${where}: unknown item ${id}`);
  };
  const virtual = new Set(virtualItems);
  for (const id of virtual) requireItem("virtual item", id);
  const recipeInputs = new Map<string, string[]>();
  const producers: { drops: readonly string[]; inputs: readonly (readonly string[])[]; tools?: readonly string[] }[] = [];
  for (const { id, out, station, inputs } of recipes) {
    requireItem(`recipe ${id} output`, out);
    const needs = inputs.map((input) => input.id);
    for (const need of needs) requireItem(`recipe ${id} input`, need);
    if (!stationIds.has(station)) problems.add(`recipe ${id}: unknown station ${station}`);
    recipeInputs.set(out, [...recipeInputs.get(out) ?? [], ...needs]);
    if (stationIds.has(station)) producers.push({ drops: [out], inputs: needs.map((need) => [need]) });
  }
  const visited = new Set<string>();
  const path: string[] = [];
  function visitRecipe(out: string) {
    const cycle = path.indexOf(out);
    if (cycle !== -1) {
      problems.add(`recipe cycle: ${[...path.slice(cycle), out].join(" -> ")}`);
      return;
    }
    if (visited.has(out)) return;
    path.push(out);
    for (const input of recipeInputs.get(out) ?? []) visitRecipe(input);
    path.pop();
    visited.add(out);
  }
  for (const out of recipeInputs.keys()) visitRecipe(out);

  for (const { id, drops, inputs = [], gate } of sources) {
    const seen = new Set<string>();
    for (const drop of drops) {
      requireItem(`source ${id} yield`, drop);
      if (seen.has(drop)) problems.add(`source ${id}: duplicate yield ${drop}`);
      seen.add(drop);
    }
    for (const need of inputs.flat()) requireItem(`source ${id} input`, need);
    const tools = gate && items.filter((item) => item.tier >= gate.tier
      && (!gate.equipped || item.slot === "main")
      && (gate.tool === "pick" ? item.moveset.includes("pick") : item.family === "axe")).map((item) => item.id);
    if (gate && !tools?.length) problems.add(`source ${id}: no ${gate.tool} at tier ${gate.tier} or higher`);
    producers.push({ drops, inputs, tools });
  }

  const obtainable = new Set<string>();
  let changed: boolean;
  do {
    changed = false;
    for (const { drops, inputs, tools } of producers) {
      if (!inputs.every((group) => group.some((id) => obtainable.has(id))) || (tools && !tools.some((id) => obtainable.has(id)))) continue;
      for (const drop of drops) {
        if (!itemIds.has(drop) || obtainable.has(drop)) continue;
        obtainable.add(drop);
        changed = true;
      }
    }
  } while (changed);

  const blocked = new Map<string, Set<string>>();
  for (const { drops, inputs, tools } of producers) {
    for (const drop of drops) {
      if (obtainable.has(drop)) continue;
      const needs = blocked.get(drop) ?? new Set<string>();
      for (const group of [...inputs, ...(tools ? [tools] : [])]) {
        if (!group.some((id) => obtainable.has(id))) for (const need of group) needs.add(need);
      }
      blocked.set(drop, needs);
    }
  }
  function pathTo(from: string, target: string, seen: Set<string>): string[] | undefined {
    if (from === target) return [from];
    if (seen.has(from)) return;
    seen.add(from);
    for (const next of blocked.get(from) ?? []) {
      const suffix = pathTo(next, target, seen);
      if (suffix) return [from, ...suffix];
    }
  }
  for (const { drops, tools } of producers) {
    for (const drop of drops) {
      if (obtainable.has(drop)) continue;
      for (const tool of tools ?? []) {
        const cycle = pathTo(tool, drop, new Set());
        if (cycle) problems.add(`tool gate cycle: ${[drop, ...cycle].join(" -> ")}`);
      }
    }
  }
  for (const id of itemIds) if (!obtainable.has(id) && !virtual.has(id)) problems.add(`item ${id}: no obtainable source`);
  return [...problems].sort();
}
