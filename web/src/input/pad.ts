// The controller: which buttons do what, the player's settings for it, and one reading a frame that play
// (padPlay.ts) and the menus (padMenu.ts) share. Button numbers are the W3C "standard" gamepad layout.

/** Held with another button, LB opens a second layer: `SHIFT + n` is LB and button n together. */
export const LB = 4;
export const SHIFT = 100;

export const PAD_ACTIONS = {
  attack: ["Combat", "Attack, mine, use tool", 7],
  block: ["Combat", "Block, aim", 6],
  dodge: ["Combat", "Dodge", 1],
  swap: ["Combat", "Switch weapon or tool", 3],
  lock: ["Combat", "Target lock", 0],
  heal: ["Combat", "Quick heal", SHIFT + 1],
  ember: ["Combat", "Ember", SHIFT + 2],
  interact: ["World", "Interact, gather, use item", 2],
  sprint: ["World", "Sprint", 10],
  steed: ["World", "Steed; below ground, climb out", SHIFT + 0],
  build: ["World", "Build mode", SHIFT + 3],
  earth: ["World", "Earthworks", SHIFT + 13],
  putBack: ["Mining", "Put a block back (hold)", SHIFT + 14],
  nextEarth: ["Mining", "Change what to put back", SHIFT + 15],
  levelGround: ["Mining", "Level the ground", SHIFT + 12],
  hotNext: ["Items", "Next hotbar slot", 5],
  hotPrevious: ["Items", "Previous hotbar slot", LB],
  bag: ["Items", "Backpack", 12],
  craft: ["Items", "Crafting", 13],
  gear: ["Items", "Equipment", 8],
  journal: ["Camera and menus", "Journal", 14],
  map: ["Camera and menus", "Map", 15],
  perspective: ["Camera and menus", "Switch perspective", 11],
  pause: ["Camera and menus", "Menu", 9],
} as const;

export type PadAction = keyof typeof PAD_ACTIONS;
export const padActions = Object.keys(PAD_ACTIONS) as PadAction[];
export type PadOverrides = Partial<Record<PadAction, number>>;
/** Kept down rather than tapped, so they cannot live on LB or in its layer. */
const HELD = new Set<PadAction>(["attack", "block", "sprint"]);
/** LB alone only ever taps; its layer follows a button for as long as it is down, which is enough to put back block after block. */
const tapOnly = (a: PadAction | null, c: number) => !!a && (HELD.has(a) ? c === LB || c >= SHIFT : a === "putBack" && c === LB);

export const PAD_NAMES = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3", "D-pad up", "D-pad down", "D-pad left", "D-pad right"] as const;
export const padLabel = (code: number) => (code >= SHIFT ? "LB + " : "") + (PAD_NAMES[code % SHIFT] ?? "?");

const validCode = (c: unknown): c is number =>
  typeof c === "number" && Number.isInteger(c) && (c >= 0 && c < PAD_NAMES.length || c >= SHIFT && c < SHIFT + PAD_NAMES.length && c !== SHIFT + LB);

export const padCode = (action: PadAction, over: PadOverrides = overrides): number => over[action] ?? PAD_ACTIONS[action][2];
export const padActionFor = (code: number, over: PadOverrides = overrides) => padActions.find((a) => padCode(a, over) === code) ?? null;

/** Puts `action` on `code`. Whatever was there takes the old place, so nothing is ever left without a button. */
export function rebindPad(action: PadAction, code: number, over: PadOverrides = overrides): { next: PadOverrides; issue: string; swapped: PadAction | null } {
  const no = (issue: string) => ({ next: over, issue, swapped: null });
  const old = padCode(action, over);
  if (!validCode(code)) return no("That button cannot be used.");
  const other = padActionFor(code, over);
  if (tapOnly(action, code)) return no(`${PAD_ACTIONS[action][1]} is held down, so it cannot share LB.`);
  if (other === action) return { next: over, issue: "", swapped: null };
  if (tapOnly(other, old)) return no(`${PAD_ACTIONS[other!][1]} is held down, so it cannot move to ${padLabel(old)}.`);
  const next = { ...over, [action]: code };
  if (other) next[other] = old;
  for (const a of padActions) if (next[a] === PAD_ACTIONS[a][2]) delete next[a];
  return { next, issue: "", swapped: other };
}

/** Stored bindings, dropped whole if any two actions would share a button or a held action sits on LB. */
export function parsePadBindings(raw: string | null): PadOverrides {
  try {
    const v = JSON.parse(raw ?? "{}") as Record<string, unknown>;
    const next: PadOverrides = {};
    for (const a of padActions) if (validCode(v?.[a])) next[a] = v[a] as number;
    // mining came after buttons could be chosen: the player's own stay, and it takes the one they left free
    for (const a of padActions) {
      if (PAD_ACTIONS[a][0] !== "Mining" || next[a] !== undefined) continue;
      let code: number = PAD_ACTIONS[a][2], taker: PadAction | undefined;
      while ((taker = padActions.find((b) => next[b] === code))) code = PAD_ACTIONS[taker][2];
      if (code !== PAD_ACTIONS[a][2]) next[a] = code;
    }
    // what is left free may be LB: that goes to the one of them that is a tap
    if (next.putBack === LB) {
      next.putBack = padCode("nextEarth", next);
      next.nextEarth = LB;
    }
    const all = padActions.map((a) => padCode(a, next));
    if (new Set(all).size !== all.length || padActions.some((a) => tapOnly(a, padCode(a, next)))) return {};
    return next;
  } catch {
    return {};
  }
}

// ------------------------------------------------------------------ settings

export type PadSettings = {
  /** camera speed, and the slower one while blocking or drawing a bow, in % */
  look: number; aim: number;
  /** how far each stick must lean before it counts, in % */
  deadLeft: number; deadRight: number;
  invertX: boolean; invertY: boolean;
  /** run by pushing the stick to its edge, as well as with L3 */
  edgeRun: boolean;
  aimAssist: boolean; vibration: boolean;
};
export const PAD_DEFAULTS: PadSettings = { look: 100, aim: 60, deadLeft: 18, deadRight: 18, invertX: false, invertY: false, edgeRun: false, aimAssist: true, vibration: true };
export const PAD_RANGES = { look: [20, 220], aim: [20, 150], deadLeft: [5, 45], deadRight: [5, 45] } as const;

export function parsePadSettings(raw: string | null): PadSettings {
  const out = { ...PAD_DEFAULTS };
  try {
    const v = JSON.parse(raw ?? "{}") as Record<string, unknown>;
    for (const k of Object.keys(PAD_RANGES) as (keyof typeof PAD_RANGES)[]) {
      const n = v?.[k];
      if (typeof n === "number" && Number.isFinite(n)) out[k] = Math.min(PAD_RANGES[k][1], Math.max(PAD_RANGES[k][0], n));
    }
    for (const k of ["invertX", "invertY", "edgeRun", "aimAssist", "vibration"] as const) if (typeof v?.[k] === "boolean") out[k] = v[k];
  } catch {
    /* the defaults */
  }
  return out;
}

const BIND_KEY = "veyrmarch.padBindings";
const SET_KEY = "veyrmarch.padSettings";
const load = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const store = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage may be off: the choice still holds for this visit */
  }
};
let overrides: PadOverrides = parsePadBindings(load(BIND_KEY));
let settings: PadSettings = parsePadSettings(load(SET_KEY));
export const padOverrides = () => overrides;
export const padSettings = () => settings;
export function savePadBindings(next: PadOverrides) {
  overrides = next;
  store(BIND_KEY, next);
}
export function savePadSettings(change: Partial<PadSettings>) {
  settings = parsePadSettings(JSON.stringify({ ...settings, ...change }));
  store(SET_KEY, settings);
}

// ------------------------------------------------------------------ reading

/** A stick with a round dead zone: nothing inside it, then a smooth climb from 0 to 1 at the rim. */
export function stick(x: number, y: number, deadPct: number): [number, number] {
  const m = Math.hypot(x, y);
  const d = deadPct / 100;
  if (!Number.isFinite(m) || m <= d) return [0, 0];
  const k = Math.min(1, (m - d) / (1 - d)) / m;
  return [x * k, y * k];
}

export type PadFrame = {
  /** a controller is connected */
  on: boolean;
  /** it was, until this frame */
  lost: boolean;
  lx: number; ly: number; rx: number; ry: number;
  down: ReadonlySet<number>;
  pressed: number[];
  released: number[];
  /** a menu took this frame's buttons: play must not act on them as well */
  used: boolean;
};
export type PadLike = Pick<Gamepad, "index" | "connected"> & { axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] };

export class PadReader {
  private down = new Set<number>();
  private index = -1;

  private busy(p: PadLike) {
    return p.buttons.some((b) => b.pressed || b.value > 0.5) || p.axes.slice(0, 4).some((a) => Math.abs(a) > 0.5);
  }

  read(pads: readonly (PadLike | null)[], s: Pick<PadSettings, "deadLeft" | "deadRight">): PadFrame {
    const live = pads.filter((p): p is PadLike => !!p && p.connected && p.buttons.length >= 10);
    let pad = live.find((p) => p.index === this.index) ?? null;
    // with several controllers, the one being used leads; it is not taken away while its own buttons are down
    if (!pad || !this.busy(pad)) pad = live.find((p) => p !== pad && this.busy(p)) ?? pad ?? live[0] ?? null;
    const lost = !pad && this.index >= 0;
    this.index = pad?.index ?? -1;
    const next = new Set<number>();
    pad?.buttons.forEach((b, i) => {
      if (i < PAD_NAMES.length && (b.pressed || b.value > 0.35)) next.add(i);
    });
    const pressed = [...next].filter((b) => !this.down.has(b));
    const released = [...this.down].filter((b) => !next.has(b));
    this.down = next;
    const [lx, ly] = pad ? stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, s.deadLeft) : [0, 0];
    const [rx, ry] = pad ? stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0, s.deadRight) : [0, 0];
    return { on: !!pad, lost, lx, ly, rx, ry, down: next, pressed, released, used: false };
  }
}

export type PadEvent = { action: PadAction; down: boolean };

/** Buttons into actions, with the LB layer: LB alone acts when it is let go, unless it was used with another button. */
export class PadLayers {
  private live = new Map<number, PadAction>();
  private chord = false;
  private held = 0;

  events(f: Pick<PadFrame, "down" | "pressed" | "released">, dt: number, over: PadOverrides = overrides): PadEvent[] {
    const out: PadEvent[] = [];
    const shift = f.down.has(LB);
    if (f.pressed.includes(LB)) {
      this.chord = false;
      this.held = 0;
    }
    if (shift) this.held += dt;
    for (const b of f.pressed) {
      if (b === LB) continue;
      const layered = shift ? padActionFor(SHIFT + b, over) : null;
      if (layered) this.chord = true;
      const action = layered ?? padActionFor(b, over);
      if (!action) continue;
      this.live.set(b, action);
      out.push({ action, down: true });
    }
    for (const b of f.released) {
      if (b === LB) {
        const tap = padActionFor(LB, over);
        if (tap && !this.chord && this.held < 0.45) out.push({ action: tap, down: true }, { action: tap, down: false });
        continue;
      }
      const action = this.live.get(b);
      this.live.delete(b);
      if (action) out.push({ action, down: false });
    }
    return out;
  }
}

/** Turn toward a foe already close to the middle of the view: part of the way each second, never a snap. Radians. */
export function assistTurn(offset: number, dt: number): number {
  const CONE = 0.17;
  return Math.abs(offset) < CONE ? offset * Math.min(1, dt * 4) : 0;
}

// ------------------------------------------------------------------ the page's own controller

const reader = new PadReader();
let frame: PadFrame = { on: false, lost: false, lx: 0, ly: 0, rx: 0, ry: 0, down: new Set(), pressed: [], released: [], used: false };
export function pollPad(): PadFrame {
  let pads: readonly (Gamepad | null)[] = [];
  try {
    pads = navigator.getGamepads?.() ?? [];
  } catch {
    /* a page may be refused the gamepad by its host */
  }
  frame = reader.read(pads, settings);
  return frame;
}
export const padFrame = () => frame;

/** A short shake, where the browser and controller have it. */
export function rumble(strong: number, weak: number, ms: number) {
  if (!settings.vibration || inputMethod() !== "pad") return;
  try {
    for (const g of navigator.getGamepads?.() ?? [])
      if (g?.connected) void g.vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => {});
  } catch {
    /* none to shake */
  }
}

// ------------------------------------------------------------------ what the player is using now

export type InputMethod = "pad" | "touch" | "keys";
let method: InputMethod = "keys";
const watchers = new Set<() => void>();
export const inputMethod = () => method;
export function setInputMethod(next: InputMethod) {
  if (next === method) return;
  method = next;
  for (const w of watchers) w();
}
export function onInputMethod(fn: () => void) {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}
