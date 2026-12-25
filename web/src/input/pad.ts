// The controller: which buttons do what, the player's settings for it, and one reading a frame that play
// (padPlay.ts) and the menus (padMenu.ts) share. Button numbers are the W3C "standard" gamepad layout.

import { ShellTaps } from "./shellTaps.ts";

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
  steed: ["World", "Steed", SHIFT + 0],
  build: ["World", "Build mode", SHIFT + 3],
  earth: ["World", "Earthworks", SHIFT + 13],
  hotNext: ["Items", "Next hotbar slot", 5],
  hotPrevious: ["Items", "Previous hotbar slot", LB],
  bag: ["Items", "Backpack", 8],
  craft: ["Items", "Crafting", 13],
  gear: ["Items", "Equipment", 12],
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
  const tapOnly = (a: PadAction | null, c: number) => !!a && HELD.has(a) && (c === LB || c >= SHIFT);
  if (tapOnly(action, code)) return no(`${PAD_ACTIONS[action][1]} is held down, so it cannot share LB.`);
  if (other === action) return { next: over, issue: "", swapped: null };
  if (tapOnly(other, old)) return no(`${PAD_ACTIONS[other!][1]} is held down, so it cannot move to ${padLabel(old)}.`);
  const next = { ...over, [action]: code };
  if (other) next[other] = old;
  for (const a of padActions) if (next[a] === PAD_ACTIONS[a][2]) delete next[a];
  return { next, issue: "", swapped: other };
}

/** View and D-pad up used to be the other way round: a layout saved then keeps them that way if the new pair would clash. */
const WAS: PadOverrides = { bag: 12, gear: 8 };

/** Stored bindings, dropped whole if any two actions would share a button or a held action sits on LB. */
export function parsePadBindings(raw: string | null): PadOverrides {
  try {
    const v = JSON.parse(raw ?? "{}") as Record<string, unknown>;
    const next: PadOverrides = {};
    for (const a of padActions) if (validCode(v?.[a])) next[a] = v[a] as number;
    const sound = (o: PadOverrides) =>
      new Set(padActions.map((a) => padCode(a, o))).size === padActions.length && !padActions.some((a) => HELD.has(a) && (padCode(a, o) === LB || padCode(a, o) >= SHIFT));
    return [next, { ...WAS, ...next }].find(sound) ?? {};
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
  /** what was let go went with the controller or the screen, not by the player's hand */
  cut?: boolean;
  /** a menu took this frame's buttons: play must not act on them as well */
  used: boolean;
};
export type PadLike = Pick<Gamepad, "index" | "connected"> & { axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] };

/** Pressed, given that it was (or was not) before. */
function isDown(b: PadLike["buttons"][number], i: number, was: boolean) {
  // a trigger goes by how far it is pulled, never by "pressed", which the app and browsers set at a touch; and it
  // is let go a little lower than it is pressed, so a pull held about the line is one press
  return i === 6 || i === 7 ? b.value > (was ? 0.25 : 0.35) : b.pressed || b.value > 0.35;
}

export class PadReader {
  private down = new Set<number>();
  private index = -1;
  /** every controller seen so far, and whether it was there at the last look */
  private seen = new Map<number, boolean>();
  /** held since before the controller or the screen came back: nothing until let go and pressed again */
  private waiting = new Map<number, Set<number>>();
  private away = false;

  /** The window lost the screen: what is held is let go, and waits like a button held through a reconnection. */
  rest() { this.away = true; }

  private settle(live: PadLike[]) {
    const gone = this.seen.size > 0 && ![...this.seen.values()].some(Boolean);
    for (const p of live) {
      const back = this.away || gone || this.seen.get(p.index) === false;
      const old = this.waiting.get(p.index);
      this.waiting.set(p.index, new Set(p.buttons.flatMap((b, i) => ((back || old?.has(i)) && isDown(b, i, !!old?.has(i)) ? [i] : []))));
    }
    for (const i of this.seen.keys()) this.seen.set(i, false);
    for (const p of live) this.seen.set(p.index, true);
  }

  private busy(p: PadLike) {
    return p.buttons.some((b) => b.pressed || b.value > 0.5) || p.axes.slice(0, 4).some((a) => Math.abs(a) > 0.5);
  }

  read(pads: readonly (PadLike | null)[], s: Pick<PadSettings, "deadLeft" | "deadRight">, tapped?: (pad: PadLike) => readonly number[], stale?: (pad: PadLike) => ReadonlySet<number>): PadFrame {
    const live = pads.filter((p): p is PadLike => !!p && p.connected && p.buttons.length >= 10);
    this.settle(live);
    const cut = this.away || (this.index >= 0 && !live.some((p) => p.index === this.index));
    this.away = false;
    let pad = live.find((p) => p.index === this.index) ?? null;
    // with several controllers, the one being used leads; it is not taken away while its own buttons are down
    if (!pad || !this.busy(pad)) pad = live.find((p) => p !== pad && this.busy(p)) ?? pad ?? live[0] ?? null;
    const lost = !pad && this.index >= 0;
    this.index = pad?.index ?? -1;
    const next = new Set<number>();
    const taps = (pad && tapped?.(pad)) ?? [];
    const waiting = pad && this.waiting.get(pad.index);
    // the app saw it let go and pressed again between two looks
    for (const b of taps) waiting?.delete(b);
    const held = pad && stale?.(pad);
    pad?.buttons.forEach((b, i) => {
      if (i < PAD_NAMES.length && !waiting?.has(i) && !held?.has(i) && isDown(b, i, this.down.has(i))) next.add(i);
    });
    // a press that came and went since the last look counts for this one
    for (const b of taps) next.add(b);
    const pressed = [...next].filter((b) => !this.down.has(b));
    const released = [...this.down].filter((b) => !next.has(b));
    this.down = next;
    const [lx, ly] = pad ? stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, s.deadLeft) : [0, 0];
    const [rx, ry] = pad ? stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0, s.deadRight) : [0, 0];
    return { on: !!pad, lost, lx, ly, rx, ry, down: next, pressed, released, cut, used: false };
  }
}

/**
 * After a controller is lost, the press that answers the notice only answers it: it must not also close, buy or
 * resume whatever is under it. `take` says whether this frame's buttons are that press.
 */
export class PadReturn {
  private gone = false;
  private holding = false;
  lose() { this.gone = true; this.holding = false; }
  /** the player carried on by touch or keys instead */
  clear() { this.gone = this.holding = false; }
  take(f: Pick<PadFrame, "down" | "pressed">): boolean {
    if (this.gone && f.pressed.length) {
      this.gone = false;
      this.holding = true;
    }
    if (!this.holding) return false;
    this.holding = f.down.size > 0;
    return true;
  }
}

export type PadEvent = { action: PadAction; down: boolean };

/** Buttons into actions, with the LB layer: LB alone acts when it is let go, unless it was used with another button. */
export class PadLayers {
  private live = new Map<number, PadAction>();
  private chord = false;
  private held = 0;

  events(f: Pick<PadFrame, "down" | "pressed" | "released" | "cut">, dt: number, over: PadOverrides = overrides): PadEvent[] {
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
        if (tap && !f.cut && !this.chord && this.held < 0.45) out.push({ action: tap, down: true }, { action: tap, down: false });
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
const taps = new ShellTaps();
// only the Xbox app has this; in a browser nothing is listened for
(globalThis as { chrome?: { webview?: { addEventListener?: (type: "message", on: (e: { data: unknown }) => void) => void } } })
  .chrome?.webview?.addEventListener?.("message", (e) => {
    taps.hear(e.data);
    const t = (e.data as { t?: string } | null)?.t;
    if (t === "rest" || t === "suspend") reader.rest();
  });
(globalThis as { addEventListener?: typeof addEventListener }).addEventListener?.("blur", () => { taps.rest(); reader.rest(); });
/** Only the app's own controller: the browser's copy of the same one is sampled as it always was. */
const isApp = (p: PadLike) => !!(p as { id?: string }).id?.includes("Veyrmarch shell");
const tapped = (p: PadLike) => (isApp(p) ? taps.take(p.index) : []);
const none: ReadonlySet<number> = new Set();
const stale = (p: PadLike) => (isApp(p) ? taps.stale(p.index) : none);
let frame: PadFrame = { on: false, lost: false, lx: 0, ly: 0, rx: 0, ry: 0, down: new Set(), pressed: [], released: [], used: false };
export function pollPad(): PadFrame {
  let pads: readonly (Gamepad | null)[] = [];
  try {
    pads = navigator.getGamepads?.() ?? [];
  } catch {
    /* a page may be refused the gamepad by its host */
  }
  frame = reader.read(pads, settings, tapped, stale);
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
