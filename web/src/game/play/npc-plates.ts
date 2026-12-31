/**
 * Names over the people near you, and a speech bubble for whoever is greeting you. Only the nearest few at once, so
 * a phone screen is never a wall of labels; nobody is named through a wall. DOM only: no draw calls.
 */

export type Label = { id: string; x: number; y: number; z: number; name: string; role: string; say: string };

const NEAR = 9, HEAR = 14;
/** what a label must not lie under: touch buttons, the prompt, the hint card, the compass and the objective */
const HUD = ".vm-cluster .vm-btn, .vm-eye, .vm-tip, .vm-home-toggle, .vm-compass, .vm-tracker";

/** Which labels to show, nearest first: `max` in all and at most two of them speaking. */
export function pickLabels(all: Label[], me: { x: number; z: number }, max: number): { l: Label; d: number }[] {
  let speaking = 0;
  return all
    .map((l) => ({ l, d: Math.hypot(l.x - me.x, l.z - me.z) }))
    .filter((o) => o.d < (o.l.say ? HEAR : NEAR))
    .sort((a, b) => a.d - b.d)
    // a third caller keeps their name and loses their bubble
    .map((o) => (o.l.say && ++speaking > 2 ? { l: { ...o.l, say: "" }, d: o.d } : o))
    .filter((o) => (o.l.name || o.l.say) && (o.l.say || o.d < NEAR))
    .slice(0, max);
}

/** True when more than a post stands between two points: a run of solid ground at least `thick` metres long. */
export function walled(hit: (x: number, z: number) => boolean, ax: number, az: number, bx: number, bz: number, thick = 1) {
  const d = Math.hypot(bx - ax, bz - az), step = 0.5;
  let run = 0;
  for (let s = step; s < d - 0.6; s += step) {
    run = hit(ax + ((bx - ax) * s) / d, az + ((bz - az) * s) / d) ? run + step : 0;
    if (run >= thick) return true;
  }
  return false;
}

/** The HUD's corners (health and quest on the left, minimap on the right): a name there would print over them. */
export function underHud(x: number, y: number, w: number, h: number) {
  return (x < Math.min(300, w * 0.36) && y < Math.min(260, h * 0.55)) || (x > w - 170 && y < Math.min(190, h * 0.45));
}

export type Box = { l: number; t: number; r: number; b: number };

/**
 * The bottom edge for a label `w` by `h` centred on `x`: `y`, or just above whatever button or hint it would lie
 * under. Null when it would have to move further than `most` from the person's head to be read.
 */
export function dodge(x: number, y: number, w: number, h: number, boxes: Box[], most = 90): number | null {
  let at = y;
  for (let tries = 0; tries <= boxes.length; tries++) {
    const b = boxes.find((o) => x + w / 2 > o.l && x - w / 2 < o.r && at > o.t && at - h < o.b);
    if (!b) return at - h < 0 ? null : at;
    at = b.t - 2;
    if (y - at > most) return null;
  }
  return null;
}

type Plate = { el: HTMLElement; say: HTMLElement; picked: boolean; hidden: boolean; checked: number; a: number; w: number; h: number; /** as last written */ opacity: string; transform: string };
type Placed = { p: Plate; at: { x: number; y: number }; y: number | null; far: number };

export class NpcPlates {
  private plates = new Map<string, Plate>();
  private t = 0;
  private root: HTMLElement;
  private boxes: Box[] = [];
  private measured = -1;
  private placed: Placed[] = [];

  constructor(root: HTMLElement) {
    this.root = root;
  }

  update(
    dt: number,
    labels: Label[],
    me: { x: number; z: number },
    cam: { x: number; z: number },
    project: (x: number, y: number, z: number) => { x: number; y: number } | null,
    hit: (x: number, z: number) => boolean,
  ) {
    this.t += dt;
    const w = window.innerWidth;
    if (labels.length && this.t - this.measured > 0.4) {
      this.measured = this.t;
      this.boxes = [...document.querySelectorAll(HUD)].map((e) => e.getBoundingClientRect()).filter((q) => q.width > 0).map((q) => ({ l: q.left, t: q.top, r: q.right, b: q.bottom }));
    }
    for (const p of this.plates.values()) p.picked = false;
    const taken = [...this.boxes];
    for (const { l, d } of pickLabels(labels, me, w < 1000 ? 3 : 5)) {
      const at = project(l.x, l.y + (l.name ? 0.3 : 0.12), l.z);
      if (!at || at.x < 0 || at.x > w || at.y < 0 || underHud(at.x, at.y, w, window.innerHeight)) continue;
      let p = this.plates.get(l.id);
      if (!p) {
        const el = document.createElement("div");
        el.className = "vm-npc";
        const say = document.createElement("p"), name = document.createElement("b"), role = document.createElement("i");
        name.textContent = l.name;
        role.textContent = l.role;
        el.append(say, name, role);
        this.root.appendChild(el);
        p = { el, say, picked: true, hidden: false, checked: -1, a: 0, w: 0, h: 0, opacity: "", transform: "" };
        this.plates.set(l.id, p);
      }
      if (this.t - p.checked > 0.25) {
        p.checked = this.t;
        p.hidden = walled(hit, cam.x, cam.z, l.x, l.z);
      }
      p.picked = true;
      if (p.say.textContent !== l.say || !p.w) {
        p.say.textContent = l.say;
        p.w = p.el.offsetWidth;
        p.h = p.el.offsetHeight;
      }
      const y = dodge(at.x, at.y, p.w, p.h, taken);
      // the next one along keeps clear of this one too
      if (y !== null && !p.hidden) taken.push({ l: at.x - p.w / 2, t: y - p.h, r: at.x + p.w / 2, b: y });
      this.placed.push({ p, at, y, far: l.say ? 1 : Math.min(1, (NEAR - d) / 2) });
    }
    // written once all are placed: a size asked for after a style was set makes the browser lay the page out there and then
    for (const { p, at, y, far } of this.placed) {
      p.a += ((p.hidden || y === null ? 0 : far) - p.a) * Math.min(1, dt * 8);
      const opacity = p.a.toFixed(2), transform = `translate3d(${at.x.toFixed(1)}px, ${(y ?? at.y).toFixed(1)}px, 0) translate(-50%, -100%)`;
      if (opacity !== p.opacity) p.el.style.opacity = p.opacity = opacity;
      if (transform !== p.transform) p.el.style.transform = p.transform = transform;
    }
    this.placed.length = 0;
    for (const [id, p] of this.plates) {
      if (p.picked) continue;
      p.el.remove();
      this.plates.delete(id);
    }
  }
}
