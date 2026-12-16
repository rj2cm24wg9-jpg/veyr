import { memo, useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import { HEAL_CAP } from "../../game/rules";
import type { GameApi, Press } from "../../game/Game";
import { Glyph } from "../icons";

/**
 * Touch and mouse input for the world. One layer catches every pointer: a floating stick on the left
 * of the screen (touch only), drag-to-look elsewhere, and a tap with the mouse to strike. Pointer events
 * track each finger separately, so moving, looking and attacking all work at once. Keyboard and gamepad
 * are handled by the game itself and never reach this file.
 */

const R = 54;

export const TouchLayer = memo(function TouchLayer({ api, building }: { api: GameApi; building: boolean }) {
  const layer = useRef<HTMLDivElement>(null);
  const stick = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const looks = useRef(new Map<number, { x: number; y: number; moved: number; mouse: boolean }>());
  const [knob, setKnob] = useState<{ ox: number; oy: number; kx: number; ky: number } | null>(null);

  useEffect(() => () => api.setStick(0, 0), [api]);

  const down = (e: RPE<HTMLDivElement>) => {
    const el = layer.current!;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const w = el.clientWidth;
    if (e.pointerType !== "mouse" && e.clientX < w * 0.46 && !stick.current) {
      stick.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
      setKnob({ ox: e.clientX, oy: e.clientY, kx: 0, ky: 0 });
    } else looks.current.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0, mouse: e.pointerType === "mouse" });
  };
  const move = (e: RPE<HTMLDivElement>) => {
    if (building && e.pointerType === "mouse") api.aimBuild(e.clientX, e.clientY);
    const s = stick.current;
    if (s && s.id === e.pointerId) {
      let dx = e.clientX - s.ox;
      let dy = e.clientY - s.oy;
      const d = Math.hypot(dx, dy);
      if (d > R * 1.6) {
        // drag the stick base along so the thumb never runs off it
        s.ox += (dx / d) * (d - R * 1.6);
        s.oy += (dy / d) * (d - R * 1.6);
        dx = e.clientX - s.ox;
        dy = e.clientY - s.oy;
      }
      const dd = Math.hypot(dx, dy);
      const k = dd > R ? R / dd : 1;
      setKnob({ ox: s.ox, oy: s.oy, kx: dx * k, ky: dy * k });
      const mag = Math.min(1, dd / R);
      const dead = 0.12;
      const m = mag < dead ? 0 : (mag - dead) / (1 - dead);
      api.setStick(dd > 0 ? (dx / dd) * m : 0, dd > 0 ? (-dy / dd) * m : 0);
      return;
    }
    const l = looks.current.get(e.pointerId);
    if (l) {
      const dx = e.clientX - l.x;
      const dy = e.clientY - l.y;
      l.x = e.clientX;
      l.y = e.clientY;
      l.moved += Math.abs(dx) + Math.abs(dy);
      if (!l.mouse || e.buttons) api.look(dx * (l.mouse ? 0.8 : 1.15), dy * (l.mouse ? 0.8 : 1.0));
    }
  };
  const up = (e: RPE<HTMLDivElement>) => {
    const s = stick.current;
    if (s && s.id === e.pointerId) {
      stick.current = null;
      setKnob(null);
      api.setStick(0, 0);
      if (building && e.type !== "pointercancel" && Math.hypot(e.clientX - s.ox, e.clientY - s.oy) < 6) api.aimBuild(e.clientX, e.clientY);
    }
    const l = looks.current.get(e.pointerId);
    if (l) {
      looks.current.delete(e.pointerId);
      if (building && l.moved < 6 && e.type !== "pointercancel") {
        api.aimBuild(e.clientX, e.clientY);
        if (l.mouse && e.button === 0) api.build("place");
      } else if (l.mouse && l.moved < 6) {
        api.press("attackDown");
        api.press("attackUp");
      }
    }
  };

  return (
    <>
      <div ref={layer} className="vm-touch" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} />
      {knob ? (
        <div className="vm-stick" style={{ left: knob.ox, top: knob.oy }}>
          <div className="vm-knob" style={{ transform: `translate(${knob.kx}px, ${knob.ky}px)` }} />
        </div>
      ) : (
        <div className="vm-stick vm-stick-ghost" onPointerDown={(e) => { if (e.pointerType !== "mouse") down(e); }}>
          <div className="vm-knob" />
        </div>
      )}
    </>
  );
});

/** Pointer handlers that press a game action on touch-down and, for holds, release it on lift. Shared by every HUD button. */
export function pressProps(api: GameApi, p: Press, release?: Press) {
  return {
    onPointerDown: (e: RPE) => {
      e.stopPropagation();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety; the press still counts */
      }
      api.press(p);
    },
    onPointerUp: (e: RPE) => {
      e.stopPropagation();
      if (release) api.press(release);
    },
    onPointerCancel: () => release && api.press(release),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

export type CombatProps = {
  api: GameApi;
  /** "calm" fades the secondary buttons; "combat" brings them all up */
  ctx: "calm" | "combat";
  charge: number;
  shield: boolean;
  ember: boolean;
  emberReady: boolean;
  locked: boolean;
  /** a foe is held, fighting, or close enough to hold */
  showLock: boolean;
  bandages: number;
  showHeal: boolean;
  steedHas: boolean;
  steedRiding: boolean;
};

/**
 * The thumb cluster. The attack button sits in the corner; dodge, block and ember arc round it
 * (inner ring), then heal, hold-a-foe and steed (outer ring). Context decides which of them show.
 */
export const CombatCluster = memo(function CombatCluster(p: CombatProps) {
  const { api } = p;
  return (
    <div className="vm-cluster" data-ctx={p.ctx}>
      <button type="button" className={`vm-btn vm-primary vm-attack${p.charge > 0 ? " is-charging" : ""}`} {...pressProps(api, "attackDown", "attackUp")} aria-label="Attack">
        <svg className="vm-charge" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="46" pathLength={1} strokeDasharray={`${p.charge} 1`} />
        </svg>
        <Glyph name="sword" size={34} />
        <kbd className="vm-key">J</kbd>
      </button>
      <button type="button" className="vm-btn vm-slot-1 vm-dodge" {...pressProps(api, "dodge")} aria-label="Dodge">
        <Glyph name="dodge" size={26} />
        <kbd className="vm-key">K</kbd>
      </button>
      <button type="button" className={`vm-btn vm-slot-2 vm-block${p.shield ? "" : " is-dim"}`} {...pressProps(api, "blockDown", "blockUp")} aria-label="Block">
        <Glyph name="shield" size={24} />
        <kbd className="vm-key">F</kbd>
      </button>
      {p.ember && (
        <button type="button" className={`vm-btn vm-slot-3 vm-ember${p.emberReady ? "" : " is-dim"}`} {...pressProps(api, "ember")} aria-label="Ember">
          <Glyph name="flame" size={24} />
          <kbd className="vm-key">Q</kbd>
        </button>
      )}
      {p.showHeal && (
        <button type="button" className={`vm-btn vm-slot-4 vm-heal${p.bandages ? "" : " is-dim"}`} {...pressProps(api, "heal")} aria-label={`Heal: ${p.bandages} of ${HEAL_CAP} healing items`}>
          <Glyph name="heal" size={20} />
          {p.bandages > 0 && <b>{p.bandages}</b>}
          <kbd className="vm-key">H</kbd>
        </button>
      )}
      {p.showLock && (
        <button type="button" className={`vm-btn vm-slot-5 vm-lock${p.locked ? " is-on" : ""}`} {...pressProps(api, "lock")} aria-label="Hold a foe in view" aria-pressed={p.locked}>
          <Glyph name="target" size={20} />
          <kbd className="vm-key">T</kbd>
        </button>
      )}
      {p.steedHas && (
        <button type="button" className={`vm-btn vm-slot-6 vm-steed${p.steedRiding ? " is-on" : ""}`} {...pressProps(api, "steed")} aria-label={p.steedRiding ? "Get down from your steed" : "Whistle for your steed"} aria-pressed={p.steedRiding}>
          <Glyph name="steed" size={20} />
          <kbd className="vm-key">G</kbd>
        </button>
      )}
    </div>
  );
});
