// Every menu by controller. It works on whatever screen is open: the controls already on it are the stops, so a new
// menu needs nothing special. The highlight is `data-pad-focus` (React leaves unknown attributes alone).
import type { PadFrame } from "./pad";
import { Repeat, nearest, type Dir } from "./spatial.ts";

/** Screens that take the controller, nearest the player last. */
const ROOTS = [".vm-title", ".vm-creator", ".earth-panel", ".vm-talk-wrap", ".vm-panel-screen", ".vm-home-modal", ".vm-reward", ".vm-dead", ".vm-platform", ".vm-osk", ".vm-qr"];
const STOPS = "button:not(:disabled), input:not(:disabled):not([type=file]), select:not(:disabled), summary, [role=button][tabindex='0']";
const FIRST = [".vm-osk-key", "[data-pad-first]", ".vm-item", ".vm-reply", ".vm-craft-pick", ".vm-card.sel .primary", ".vm-card .primary", ".primary", "[aria-pressed=true]"];
const SHOWN = ".vm-item[aria-pressed=true], .vm-craft-pick[aria-pressed=true]";
const NO_BACK = ".vm-dead, .vm-title, .vm-platform";
/** Even on those, a screen's own Back button still answers B ("Which Xbox is this?"). */
const stays = (root: Element) => root.matches(NO_BACK) && !root.querySelector("[aria-label=Back]");
const MARK = "data-pad-focus";

const shown = (el: Element) => {
  // a folded section still gives the controls inside it a size
  if (el.tagName !== "SUMMARY" && el.closest("details:not([open])")) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
};
export function menuRoot(): HTMLElement | null {
  for (let i = ROOTS.length - 1; i >= 0; i--)
    for (const el of document.querySelectorAll<HTMLElement>(ROOTS[i])) if (shown(el)) return el;
  return null;
}
/** A cross in the corner: never highlighted unless the player goes there, or the next A would shut the screen. */
const isClose = (el: Element) => el.classList.contains("vm-icon") || /^Close\b/.test(el.getAttribute("aria-label") ?? "");
const isText = (el: Element | null): el is HTMLInputElement => el instanceof HTMLInputElement && !/^(range|checkbox|radio)$/.test(el.type);

/** Sets a React-controlled field and tells React. */
export function typeInto(el: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

const escape = () => window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape", bubbles: true, cancelable: true }));

export class PadMenu {
  /** a menu has the controller */
  open = false;
  /** B leaves this menu */
  get leaves() { return !!this.root && !stays(this.root); }
  private root: HTMLElement | null = null;
  private at: HTMLElement | null = null;
  private detail = false;
  /** frames spent with nothing but a cross to land on */
  private waits = 0;
  private box = { left: 0, top: 0, right: 0, bottom: 0 };
  private repeat = new Repeat();
  /** a button has been pressed since this menu opened */
  private touched = false;
  /** the field the letters were opened for: the highlight goes back to it */
  private typing: HTMLElement | null = null;

  private editText: (el: HTMLInputElement) => void;
  constructor(editText: (el: HTMLInputElement) => void) { this.editText = editText; }

  private stops(root: HTMLElement) {
    // a card with buttons of its own is not a stop as well: the buttons inside it could never be reached
    return [...root.querySelectorAll<HTMLElement>(STOPS)].filter((el) => shown(el) && !(el.matches("[role=button]") && el.querySelector("button")));
  }

  private focus(el: HTMLElement) {
    this.waits = 0;
    if (el === this.at && el.hasAttribute(MARK)) return;
    this.clear();
    this.at = el;
    el.setAttribute(MARK, "");
    // a text field is only marked: focusing it could raise the system keyboard over ours
    if (isText(el)) (document.activeElement as HTMLElement | null)?.blur?.();
    else el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    // moving onto a character's card shows that character, as tapping the card does
    const card = el.closest<HTMLElement>(".vm-card[role=button]:not(.sel)");
    if (card) card.click();
    // moving onto an item or recipe shows it, as touching it does
    if (el.matches(".vm-item, .vm-craft-pick") && el.getAttribute("aria-pressed") !== "true") el.click();
  }

  clear() {
    for (const el of document.querySelectorAll(`[${MARK}]`)) el.removeAttribute(MARK);
    this.at = null;
  }

  private settle(root: HTMLElement) {
    // a list that arrives late (characters, worlds) takes the highlight, as long as the player has not moved it
    if (!this.touched && this.at?.matches(".vm-icon, .vm-creator-actions .primary") && root.contains(this.at)) {
      const all = this.stops(root);
      const late = all.find((el) => el.matches(".vm-card.sel .primary")) ?? all.find((el) => el.matches(".vm-card .primary"));
      if (late) return this.focus(late);
    }
    if (this.at && this.at.isConnected && root.contains(this.at) && !(this.at as HTMLButtonElement).disabled && shown(this.at)) {
      if (!this.at.hasAttribute(MARK)) this.at.setAttribute(MARK, "");
      this.box = this.at.getBoundingClientRect();
      this.detail = !!this.at.closest(".vm-detail");
      return;
    }
    const all = this.stops(root);
    if (!all.length) return this.clear();
    let next: HTMLElement | undefined;
    const lead = all.find((el) => el.matches("[data-pad-first]"));
    if (lead) next = lead;
    else if (this.at && this.root === root && this.detail && all.some((el) => el.matches(SHOWN))) next = all.find((el) => el.matches(SHOWN)); // equipped or used up: back to the item
    else if (this.at && this.root === root) {
      // the control went (sold, crafted, moved): take the one nearest to where it was
      const mx = (this.box.left + this.box.right) / 2, my = (this.box.top + this.box.bottom) / 2;
      const far = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return Math.hypot((r.left + r.right) / 2 - mx, (r.top + r.bottom) / 2 - my); };
      const safe = all.filter((el) => !isClose(el));
      // everything else is switched off while an item moves: wait that out
      if (!safe.length && this.waits++ < 120) return;
      next = (safe.length ? safe : all).reduce((a, b) => (far(b) < far(a) ? b : a));
    } else {
      const active = document.activeElement as HTMLElement | null;
      next = active && all.includes(active) && !isClose(active) ? active : undefined;
      for (const s of FIRST) next ??= all.find((el) => el.matches(s));
      // never the cross: while a list loads there is nothing else, and it would stay there for the next A to leave by
      next ??= all.find((el) => !isClose(el));
    }
    if (next) this.focus(next);
  }

  private move(root: HTMLElement, dir: Dir) {
    const at = this.at;
    if (!at) return;
    if (at instanceof HTMLInputElement && at.type === "range" && (dir === "left" || dir === "right")) {
      const step = Number(at.step) || 1;
      const by = Math.max(step, Math.round((Number(at.max) - Number(at.min)) / 20 / step) * step);
      typeInto(at, String(Math.min(Number(at.max), Math.max(Number(at.min), Number(at.value) + (dir === "right" ? by : -by)))));
      return;
    }
    const all = this.stops(root).filter((el) => el !== at);
    const from = at.getBoundingClientRect();
    const own = at.closest(".vm-scroll");
    // rows scrolled out of another list are not on screen, so they are not "above" or "below" anything
    const inView = (el: HTMLElement) => {
      const s = el.closest(".vm-scroll");
      if (!s || s === own || s.contains(at)) return true;
      const a = el.getBoundingClientRect(), b = s.getBoundingClientRect();
      return a.bottom > b.top + 4 && a.top < b.bottom - 4 && a.right > b.left + 4 && a.left < b.right - 4;
    };
    const near = own ? all.filter((el) => own.contains(el)) : [];
    for (const list of [near, all.filter(inView)]) {
      const i = nearest(from, list.map((el) => el.getBoundingClientRect()), dir);
      if (i >= 0 && !(list === near && (dir === "left" || dir === "right") && offRow(from, list[i].getBoundingClientRect()))) return this.focus(list[i]);
    }
  }

  private confirm(root: HTMLElement) {
    const at = this.at;
    if (root.matches(".vm-talk-wrap") && !at) return root.querySelector<HTMLElement>(".vm-talk")?.click();
    if (!at) return;
    if (isText(at)) return this.editText((this.typing = at));
    if (at.matches(".vm-item, .vm-craft-pick") && at.getAttribute("aria-pressed") === "true") {
      const act = [...(root.querySelector(".vm-detail")?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])].filter(shown);
      const main = act.find((b) => b.matches(".primary")) ?? act[0];
      if (main) this.focus(main);
      return;
    }
    at.click();
  }

  private back(root: HTMLElement) {
    if (stays(root)) return;
    // out of an item's details, back to the item
    if (this.at?.closest(".vm-detail")) {
      const item = root.querySelector<HTMLElement>(SHOWN);
      if (item) return this.focus(item);
    }
    const buttons = this.stops(root).filter((b) => b.tagName === "BUTTON");
    const out = buttons.find((b) => /^(Back|Close\b.*|Leave)$/.test(b.getAttribute("aria-label") ?? "")) ??
      buttons.find((b) => /^(Back|Cancel|Close|Take them|Keep exploring|Resume)$/.test((b.textContent ?? "").trim()));
    if (out) out.click();
    else escape();
  }

  private cycle(root: HTMLElement, sel: string, by: number) {
    const tabs = [...root.querySelectorAll<HTMLElement>(sel)].filter((b) => !(b as HTMLButtonElement).disabled && shown(b));
    if (!tabs.length) return false;
    const i = tabs.findIndex((b) => b.classList.contains("on"));
    const to = tabs[(i + by + tabs.length) % tabs.length];
    to.click();
    this.focus(to);
    return true;
  }

  /** Returns whether a menu had the controller this frame. */
  step(f: PadFrame, dt: number, using: boolean): boolean {
    const root = menuRoot();
    this.open = !!root;
    if (!root || !using) {
      if (this.at) this.clear();
      this.root = root;
      return this.open;
    }
    if (root !== this.root) {
      const typed = this.root?.matches(".vm-osk") ? this.typing : null;
      this.clear();
      this.touched = false;
      if (typed && root.contains(typed)) this.focus(typed);
    }
    this.settle(root);
    this.root = root;
    const d = f.down;
    const dir: Dir | null = d.has(12) ? "up" : d.has(13) ? "down" : d.has(14) ? "left" : d.has(15) ? "right"
      : Math.hypot(f.lx, f.ly) < 0.5 ? null : Math.abs(f.lx) > Math.abs(f.ly) ? (f.lx > 0 ? "right" : "left") : f.ly > 0 ? "down" : "up";
    const go = this.repeat.step(dir, dt);
    if (go || f.pressed.length) this.touched = true;
    if (go) this.move(root, go);
    if (f.ry) {
      const box = this.at?.closest<HTMLElement>(".vm-scroll");
      const list = box && box.scrollHeight > box.clientHeight ? box : [...root.querySelectorAll<HTMLElement>(".vm-scroll")].find((s) => s.scrollHeight > s.clientHeight + 4) ?? root;
      list.scrollTop += f.ry * 1100 * dt;
    }
    for (const b of f.pressed) {
      if (b === 0) this.confirm(root);
      else if (b === 1) this.back(root);
      else if (b === 9) this.back(root); // on the letters, Menu is Done, as on the console's own
      else if (b === 4 || b === 5) {
        if (!root.matches(".vm-osk")) this.cycle(root, ".vm-tabs button", b === 5 ? 1 : -1);
      } else if (b === 6 || b === 7) this.cycle(root, ".vm-bag-cats button", b === 7 ? 1 : -1);
      else if (b === 2) root.querySelector<HTMLElement>("[data-pad-x], .vm-detail-actions .primary:not(:disabled), .vm-craft-go:not(:disabled)")?.click();
      else if (b === 3) root.querySelector<HTMLElement>("[data-pad-y]")?.click();
      // the screen may have changed under the press
      if (menuRoot() !== root) break;
    }
    return true;
  }
}

function offRow(a: DOMRect, b: DOMRect) {
  return Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) <= 0;
}
