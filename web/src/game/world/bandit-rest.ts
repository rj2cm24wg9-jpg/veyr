import { CylinderGeometry, type Vector3 } from "three";
import type { PlayerState } from "../play/env.ts";
import type { Place } from "./fire-warmth.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";
import type { ZoneInteract } from "./zone.ts";

/**
 * A log by the bandits' fire for whoever has won it. Sit, and wounds close and breath comes back; get up warm, and for a
 * while after wounds go on closing between fights. A blow, a bandit coming up, or a step of your own has you on your feet.
 *
 * Nothing is sent and nothing is saved. A player who rests is put exactly on one of the log's two places, facing the
 * fire, and everybody's game draws a body on that very spot sitting (fire-warmth.ts): being there is the message.
 */
export const REST = {
  fill: 6, // seconds to be warm through
  last: 120, // seconds that lasts
  health: 0.05, // of your health, each second on the log
  breath: 25, // stamina, the same
  ease: 1, // health each second while warmed, out of a fight
  safe: 14, // no sitting down with a bandit on his feet this near (he notices you at 13)
  alarm: 12, // and up again if one comes this near
};
const STEP = 0.15; // m/s: you mean to walk
const GLIDE = 0.4; // seconds to the log
const REACH = 2.3;
const SHOVE = 2.2; // m/s, gone in a quarter of a metre

/** What a zone is handed is the game's own player: these parts of him are not in the type. */
type Body = PlayerState & { vx?: number; vz?: number; kx?: number; kz?: number; stam?: number; maxStam?: number; regenT?: number; action?: string };

export type Warmth = { warm: number; sitting: boolean };

export function buildBanditRest(put: typeof Put, ctx: Ctx, f: Frame, fire: Vector3, env: { players: () => PlayerState[]; say: (s: string) => void }, foe: (at: Vector3, r: number) => boolean, show: (w: Warmth) => void = warmthCard()) {
  put(ctx, "bark", new CylinderGeometry(0.17, 0.2, 2.1, 9).rotateZ(Math.PI / 2), f, 0, 0.17, 0, 0, 0, 0, 0x6a5644);
  for (const s of [-1, 1]) put(ctx, "bark", new CylinderGeometry(0.15, 0.15, 0.02, 9).rotateZ(Math.PI / 2), f, s * 1.055, 0.17, 0, 0, 0, 0, 0xb09468, false); // sawn ends

  // to the centimetre, as players' places are sent
  const cm = (v: number) => Math.round(v * 100) / 100;
  const places: Place[] = [-0.5, 0.5].map((x) => {
    const at = f.at(x, 0, 0);
    at.set(cm(at.x), at.y, cm(at.z));
    return { at, yaw: cm(Math.atan2(fire.x - at.x, fire.z - at.z)) };
  });
  const mid = f.at(0, 0, 0);

  let on: Place | null = null, since = 0, settled = false, told = false, warm = 0, from = { x: 0, z: 0 };
  const me = () => env.players()[0] as Body | undefined;
  const hurt = (p: Body) => (p.regenT ?? 0) > 0;
  const free = (p: Body) => places
    .filter((s) => !env.players().slice(1).some((q) => !q.dead && Math.hypot(q.x - s.at.x, q.z - s.at.z) < 0.5))
    .sort((a, b) => Math.hypot(p.x - a.at.x, p.z - a.at.z) - Math.hypot(p.x - b.at.x, p.z - b.at.z))[0];
  const rise = (why?: string) => {
    // half a pace forward off the log, by the game's own shove: off the exact spot he is drawn standing, for everyone
    const p = me();
    if (on && p && !p.dead) {
      p.kx = (p.kx ?? 0) + Math.sin(on.yaw) * SHOVE;
      p.kz = (p.kz ?? 0) + Math.cos(on.yaw) * SHOVE;
    }
    on = null;
    if (why) env.say(why);
  };

  const interact: ZoneInteract = {
    x: mid.x, z: mid.z, r: REACH,
    label() {
      const p = me();
      if (!p || p.dead) return null;
      if (on) return "Stand up";
      return hurt(p) || !free(p) || foe(mid, REST.safe) ? null : "Rest by the fire";
    },
    act() {
      const p = me();
      if (!p || p.dead) return;
      if (on) return rise();
      const place = free(p);
      if (hurt(p) || !place || foe(mid, REST.safe)) return;
      on = place;
      since = 0;
      settled = told = false;
      from = { x: p.x, z: p.z };
    },
  };

  return {
    places,
    interact,
    get state(): Warmth { return { warm, sitting: !!on }; },
    /** Each frame, after the player has moved. */
    tend(dt: number) {
      const p = me();
      if (!p) return;
      if (p.dead) { warm = 0; on = null; }
      if (on) {
        const moving = Math.hypot(p.vx ?? 0, p.vz ?? 0) > STEP;
        // whoever comes at a run must first let go
        if (!moving && since >= GLIDE) settled = true;
        since += dt;
        if (hurt(p)) rise("The blow brings you up from the fire.");
        else if (foe(on.at, REST.alarm)) rise("Boots, close by. You are up from the fire.");
        else if ((moving && settled) || (p.action && p.action !== "none") || p.blocking) rise();
      }
      if (on) {
        const k = Math.min(1, since / GLIDE);
        p.x = from.x + (on.at.x - from.x) * k;
        p.z = from.z + (on.at.z - from.z) * k;
        p.yaw = on.yaw;
        p.vx = p.vz = 0;
        if (k === 1) {
          warm = Math.min(1, warm + dt / REST.fill);
          p.hp = Math.min(p.maxHp, p.hp + p.maxHp * REST.health * dt);
          if (p.stam !== undefined) p.stam = Math.min(p.maxStam ?? p.stam, p.stam + REST.breath * dt);
          if (warm === 1 && !told) {
            told = true;
            env.say("Warm through. Your wounds will mend faster for a while.");
          }
        }
      } else if (warm > 0) {
        warm = Math.max(0, warm - dt / REST.last);
        if (!hurt(p)) p.hp = Math.min(p.maxHp, p.hp + REST.ease * dt);
      }
      show({ warm, sitting: !!on });
    },
  };
}

type Box = { left: number; right: number; top: number; bottom: number };
/** The first height at which a card fits under `top` in its column without lying on anything already there. */
export function clearOf(boxes: Box[], left: number, width: number, top: number, height: number) {
  for (const b of [...boxes].sort((p, q) => p.top - q.top))
    if (b.right > left && b.left < left + width && b.bottom > top - 5 && b.top < top + height) top = b.bottom + 5;
  return top;
}

/**
 * How warm you are, under your health: it fills as you sit and runs down as you go. Its own small card on the game's
 * overlay, taken away by itself when the camp's zone stops telling it anything (a menu, another land).
 */
export function warmthCard() {
  let card: HTMLElement | null = null, was = "", gone: ReturnType<typeof setTimeout> | undefined, look = 0;
  return ({ warm, sitting }: Warmth) => {
    if (typeof document === "undefined") return;
    const left = Math.ceil(warm * REST.last), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    const now = warm <= 0 && !sitting ? "" : sitting ? (warm < 1 ? `Warming|${Math.round(warm * 20) * 5}%` : "Warm through|") : `Warmed|${clock}`;
    const t = performance.now();
    if (now === was && t < look) return;
    look = t + 400;
    was = now;
    clearTimeout(gone);
    if (!now) return card?.remove();
    const host = document.querySelector(".vm-overlay");
    if (!host) return;
    if (!card) {
      card = document.createElement("div");
      card.className = "vm-camp-warmth";
      card.setAttribute("role", "img");
      card.style.cssText = "position:absolute;box-sizing:border-box;padding:4px 9px 6px;border-radius:8px;background:linear-gradient(180deg,rgba(38,24,14,.8),rgba(20,17,14,.6));border:1px solid rgba(215,132,65,.45);color:var(--bone);font-size:13px;line-height:18px";
      card.innerHTML = `<div style="display:flex;align-items:center;gap:6px"><svg width="13" height="15" viewBox="0 0 13 15" aria-hidden="true"><path d="M6.6 0C7.4 3 11.6 5 11.6 9.4a5.1 5.1 0 0 1-10.2 0C1.4 7.2 2.7 6 3.4 4.3c.7.8 1 1.5 1.1 2.4C5.9 5 6.9 2.8 6.6 0z" fill="#e8893a"/><path d="M6.6 7.2c.5 1.5 2.1 2.2 2.1 4.1a2.2 2.2 0 0 1-4.4 0c0-1.7 1.8-2.4 2.3-4.1z" fill="#ffd98a"/></svg><b style="font-weight:600"></b><span style="margin-left:auto;font-variant-numeric:tabular-nums"></span></div><div style="height:5px;margin-top:3px;border-radius:3px;background:rgba(232,137,58,.22);overflow:hidden"><i style="display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#b8541e,#f0a64a)"></i></div>`;
    }
    if (card.parentNode !== host) host.appendChild(card);
    const [name, figure] = now.split("|");
    card.querySelector("b")!.textContent = name;
    card.querySelector("span")!.textContent = figure;
    card.querySelector("i")!.style.width = `${warm * 100}%`;
    card.setAttribute("aria-label", `${name} ${figure}`.trim());
    // just below the health bars, wherever this screen has them, and whatever else stands under those
    const bars = document.querySelector(".vm-vitals")?.getBoundingClientRect(), at = host.getBoundingClientRect();
    card.style.visibility = bars ? "" : "hidden";
    if (bars) {
      card.style.left = `${bars.left - at.left}px`;
      card.style.width = `${bars.width}px`;
      const boxes = [...document.querySelectorAll(".vm-objective,.vm-top > *,.vm-meal,.vm-guard-read,.vm-tip,.vm-toast,.vm-caption,.vm-icon,.vm-minimap")].map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.height);
      card.style.top = `${clearOf(boxes, bars.left, bars.width, bars.bottom + 5, card.offsetHeight) - at.top}px`;
    }
    gone = setTimeout(() => { card?.remove(); was = ""; }, 2500);
  };
}
