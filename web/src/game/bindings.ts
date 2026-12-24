export const BINDINGS = {
  forward: ["Movement", "Move forward", ["KeyW", "ArrowUp"]],
  back: ["Movement", "Move back", ["KeyS", "ArrowDown"]],
  left: ["Movement", "Move left", ["KeyA", "ArrowLeft"]],
  right: ["Movement", "Move right", ["KeyD", "ArrowRight"]],
  sprint: ["Movement", "Sprint", ["ShiftLeft", "ShiftRight"]],
  attack: ["Combat", "Attack", ["KeyJ"]],
  dodge: ["Combat", "Dodge", ["Space", "KeyK"]],
  block: ["Combat", "Block", ["KeyF"]],
  ember: ["Combat", "Ember", ["KeyQ"]],
  heal: ["Combat", "Quick heal", ["KeyH"]],
  steed: ["Combat", "Steed", ["KeyG"]],
  lock: ["Combat", "Target lock", ["KeyT"]],
  lockLeft: ["Combat", "Previous target", ["KeyZ"]],
  lockRight: ["Combat", "Next target", ["KeyX"]],
  interact: ["Interaction", "Interact (hold to mine)", ["KeyE"]],
  putBack: ["Mining", "Put a block back (hold)", ["KeyC"]],
  nextEarth: ["Mining", "Change what to put back", ["KeyY"]],
  climbOut: ["Mining", "Climb out", ["KeyL"]],
  levelGround: ["Mining", "Level the ground", ["KeyN"]],
  bag: ["Inventory", "Bag", ["KeyI", "Tab"]],
  perspective: ["Camera and menus", "Switch perspective", ["KeyV"]],
  map: ["Camera and menus", "Map", ["KeyM"]],
  build: ["Building", "Toggle build mode", ["KeyB"]],
  rotate: ["Building", "Rotate", ["KeyR"]],
  salvage: ["Building", "Toggle salvage", ["KeyX"]],
  place: ["Building", "Place or remove", ["KeyE"]],
  next: ["Building", "Next piece", ["BracketRight"]],
  previous: ["Building", "Previous piece", ["BracketLeft"]],
} as const;

export type Binding = keyof typeof BINDINGS;
export const actions = Object.keys(BINDINGS) as Binding[];
export type Overrides = Partial<Record<Binding, string>>;
const buildOnly = new Set<Binding>(["rotate", "salvage", "place", "next", "previous"]);
const playOnly = new Set<Binding>(["attack", "block", "ember", "lock", "lockLeft", "lockRight", "interact", "putBack", "nextEarth", "climbOut", "levelGround"]);
const storageKey = "veyrmarch.bindings";
let overrides: Overrides = {};

export function codes(action: Binding, bindings = overrides): readonly string[] {
  const custom = bindings[action];
  return custom ? [custom] : BINDINGS[action][2];
}

export function bindingIssue(action: Binding, code: string, bindings = overrides) {
  if (!/^(Key[A-Z]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Bracket(Left|Right)|Space|Tab)$/.test(code))
    return "This key is reserved or unsupported.";
  if (code === "Tab" && action !== "bag") return "Tab is reserved for the Bag and menu navigation.";
  if (code === "KeyR" && action !== "rotate") return "R is reserved for the combat shortcut and build rotation.";
  const conflict = actions.find(other => other !== action && codes(other, bindings).includes(code) &&
    !(buildOnly.has(action) && playOnly.has(other)) && !(playOnly.has(action) && buildOnly.has(other)));
  return conflict ? `Already used by ${BINDINGS[conflict][1]}.` : "";
}

/** Why one action cannot go back to its default keys (another action was moved onto one of them), or "". */
export function restoreIssue(action: Binding, bindings = overrides) {
  const next = { ...bindings };
  delete next[action];
  for (const code of BINDINGS[action][2]) {
    const issue = bindingIssue(action, code, next);
    if (issue) return issue;
  }
  return "";
}

export function parseBindings(value: string | null): Overrides {
  try {
    const parsed: unknown = JSON.parse(value ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const next = Object.fromEntries(actions.flatMap(action => {
      const code = (parsed as Overrides)[action];
      return typeof code === "string" ? [[action, code]] : [];
    })) as Overrides;
    // V, and later C, Y, L and N, used to be free. Keep an existing player's own
    // binding there and give the newer action a spare key instead.
    for (const action of ["perspective", "putBack", "nextEarth", "climbOut", "levelGround"] as const) {
      if (next[action] || !Object.values(next).includes(BINDINGS[action][2][0])) continue;
      const spare = ["KeyC", "KeyN", "KeyU", "KeyY", "KeyL", "KeyO", "KeyP"].find(code =>
        // the newest of them gives up its own key to any that came before it
        !bindingIssue(action, code, action === "levelGround" ? next : { levelGround: "-", ...next }));
      if (spare) next[action] = spare;
    }
    let invalid: Binding[];
    do {
      invalid = actions.filter(action => !!next[action] && !!bindingIssue(action, next[action]!, next));
      for (const action of invalid) delete next[action];
    } while (invalid.length);
    return next;
  } catch {
    return {};
  }
}

try { overrides = parseBindings(localStorage.getItem(storageKey)); } catch { /* storage unavailable */ }

export function saveBindings(next: Overrides) {
  overrides = { ...next };
  try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* storage unavailable */ }
}

export function matches(action: Binding, code: string) {
  return codes(action).includes(code);
}

export function isNativeControlKey(code: string, inPlay: boolean, ...elements: (Pick<HTMLElement, "tagName" | "isContentEditable" | "closest"> | null)[]) {
  return (code === "Space" || code === "Enter" || code === "NumpadEnter") &&
    elements.some(element => !!element && (
      element.isContentEditable ||
      /^(INPUT|SELECT|TEXTAREA)$/.test(element.tagName) ||
      (element.tagName === "BUTTON" && (!inPlay || !!element.closest(".vm-home-panel, .vm-prompt")))
    ));
}

export function keyLabel(code: string) {
  if (code === "BracketLeft") return "[";
  if (code === "BracketRight") return "]";
  if (code.startsWith("Shift")) return code.replace("Shift", "Shift ");
  if (code.startsWith("Arrow")) return code.replace("Arrow", "Arrow ");
  return code.replace(/^Key/, "");
}
