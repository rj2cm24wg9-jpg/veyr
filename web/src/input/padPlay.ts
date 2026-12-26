// Play by controller. Each button calls the same GameApi the touch buttons and the keyboard do: nothing here is a
// second version of an action. What a button does can follow what is in front of the player (use, mine, collect).
import type { GameApi, Hud } from "../game/Game";
import { ITEMS } from "../game/data/items";
import { PadLayers, assistTurn, padSettings, type PadAction, type PadFrame } from "./pad";

/** Prompts that are work done with the hands or a tool: the attack trigger does these too, and keeps on while held. */
export const isWork = (prompt: string) => /^(Gather|Mine|Excavate|Chop|Cut|Dig|Quarry|Harvest|Dress|Pick|Skin|Collect|Break)\b/.test(prompt);

/** Weapons that are aimed: the slower camera and the aim assist apply while they are drawn. */
const isRanged = (id: string) => ITEMS[id]?.family === "bow";

export type PadUi = { open: (what: "bag" | "craft" | "gear" | "journal") => void };

export class PadPlay {
  private layers = new PadLayers();
  private sprint = false;
  private working = false;
  private workT = 0;
  private attacking = false;
  private blocking = false;
  private flick = 0;
  private moved = false;

  constructor(private api: GameApi, private ui: PadUi) {}

  /** Lets go of everything held: a menu opened, or the controller went. */
  release() {
    if (this.attacking || this.blocking) this.api.cancelMouse(this.attacking, this.blocking);
    this.attacking = this.blocking = this.working = false;
    if (this.moved) this.api.setStick(0, 0);
    if (this.sprint) this.api.setSprint(false);
    this.moved = this.sprint = false;
  }

  /** `live` is false while a menu has the controller; the buttons are still followed, so none fires late. */
  step(f: PadFrame, hud: Hud, dt: number, live: boolean) {
    const events = this.layers.events(f, dt);
    if (!live) return this.release();
    const { api } = this;
    const s = padSettings();
    const building = !!hud.home?.building;

    const lean = Math.hypot(f.lx, f.ly);
    if (this.sprint && lean < 0.3) api.setSprint((this.sprint = false));
    if (lean || this.moved) {
      // without "run at the edge", the rim is a full walk and L3 is what runs
      const k = s.edgeRun ? 1 : 0.9;
      api.setStick(f.lx * k, -f.ly * k);
      this.moved = !!lean;
    }

    const turn = Math.abs(f.rx) > 0.8 ? Math.sign(f.rx) : 0;
    if (turn && !this.flick && hud.locked) api.press(turn > 0 ? "lockRight" : "lockLeft");
    this.flick = turn;
    const aiming = this.blocking || (this.attacking && isRanged(hud.weaponId));
    if (f.rx || f.ry) {
      const rate = (aiming ? s.aim : s.look) / 100;
      // eased, so small leans aim finely and the rim still turns quickly
      const ease = (v: number) => v * (0.35 + 0.65 * Math.abs(v));
      api.turn(ease(f.rx) * 2.9 * rate * dt * (s.invertX ? -1 : 1), ease(f.ry) * 1.7 * rate * dt * (s.invertY ? -1 : 1));
    } else if (s.aimAssist && this.attacking && isRanged(hud.weaponId) && !hud.locked) {
      const off = api.foeOffset();
      if (off !== null) api.turn(assistTurn(off, dt), 0);
    }

    const built = building && this.build(f, events.some((e) => e.down));
    for (const e of events) if (!built || !e.down) this.act(e.action, e.down, hud);

    if (this.working) {
      this.workT -= dt;
      if (this.workT <= 0) {
        if (isWork(hud.prompt)) api.press("interact");
        this.workT = 0.25;
      }
    }
  }

  /** Build mode has its own buttons, shown on the panel. Returns whether this frame's press was one of them. */
  private build(f: PadFrame, acted: boolean) {
    if (f.down.has(4) && !f.pressed.includes(4) && f.pressed.includes(3)) return false; // LB + Y still leaves
    const { api } = this;
    const map: Record<number, () => void> = {
      0: () => api.build("place"), 7: () => api.build("place"), 1: () => api.build("toggle"), 2: () => api.build("removal"), 3: () => api.build("rotate"),
      5: () => api.build("next"), 14: () => api.build("previous"), 15: () => api.build("next"), 12: () => api.build("farther"), 13: () => api.build("nearer"),
    };
    let hit = false;
    for (const b of f.pressed) if (map[b]) { map[b](); hit = true; }
    if (!hit && acted && f.released.includes(4)) { api.build("previous"); hit = true; }
    return hit;
  }

  private act(action: PadAction, down: boolean, hud: Hud) {
    const { api, ui } = this;
    if (action === "attack") {
      if (down && isWork(hud.prompt) && !hud.combat) {
        this.working = true;
        this.workT = 0.25;
        api.press("interact");
      } else if (down) {
        this.attacking = true;
        api.press("attackDown");
      } else {
        this.working = false;
        if (this.attacking) api.press("attackUp");
        this.attacking = false;
      }
      return;
    }
    if (action === "block") {
      this.blocking = down;
      api.press(down ? "blockDown" : "blockUp");
      return;
    }
    if (!down) return;
    switch (action) {
      case "sprint": api.setSprint((this.sprint = !this.sprint)); return;
      case "interact": return this.interact(hud);
      case "swap": return this.swap(hud);
      case "hotNext":
      case "hotPrevious": {
        // with one thing on the bar, stepping would land on it again, and a consumable would be used up
        const filled = hud.hotbar.slots.filter((x) => x.id).length;
        if (filled > 1 || (filled && hud.hotbar.selected < 0)) api.hotbarCycle(action === "hotNext" ? 1 : -1);
        return;
      }
      case "perspective": return api.setView({ first: !hud.view.first });
      case "map": return api.map();
      case "build": return api.build("toggle");
      case "earth": return api.earthCommand("toggle");
      case "bag": case "craft": case "gear": case "journal": return ui.open(action);
      default: return api.press(action);
    }
  }

  private interact(hud: Hud) {
    if (hud.prompt) return this.api.press("interact");
    // notices and finds outside the game's own prompt have a button of their own
    const other = document.querySelector<HTMLElement>(".vm-nb-cluster .vm-prompt");
    if (other) return other.click();
    const i = hud.hotbar.selected;
    if (hud.hotbar.slots[i]?.kind === "consumable") this.api.hotbarSelect(i);
    else this.api.press("interact");
  }

  /** Y takes the next weapon or tool on the hotbar, passing over food and bandages. */
  private swap(hud: Hud) {
    const { slots, selected } = hud.hotbar;
    for (let k = 1; k <= slots.length; k++) {
      const i = (Math.max(-1, selected) + k + slots.length) % slots.length;
      if (slots[i].id && slots[i].kind !== "consumable" && !slots[i].equipped) return this.api.hotbarSelect(i);
    }
  }
}
