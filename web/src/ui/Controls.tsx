import { Eye } from "lucide-react";
import { HEAL_CAP, isHeal } from "../game/rules";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPE } from "react";
import type { GameApi, Hud, Press } from "../game/Game";
import { Glyph } from "./icons";
import { dodgeBreath } from "./dodgeBreath";
import { PadGlyph } from "./PadGlyph";
import { blockLabel, emberLabel } from "./touchButtonLabel";
import { codes, keyLabel } from "../game/bindings";

/**
 * Touch controls: a floating stick on the left half, drag-to-look on the right half,
 * and a thumb cluster of large buttons. Pointer events track each finger separately,
 * so moving, looking and attacking all work at once.
 */

const R = 54;

/** Gold corner chip, the same shape as the heal count, so a refused roll reads on the round control. */
const DODGE_BREATH_CHIP: CSSProperties = {
  position: "absolute",
  right: -2,
  bottom: -2,
  minWidth: 18,
  height: 18,
  padding: "0 3px",
  borderRadius: "var(--r-xl-l)",
  background: "var(--gold)",
  color: "#1c1208",
  fontSize: "var(--fs-caption)",
  lineHeight: "18px",
  fontWeight: 700,
  textAlign: "center",
  pointerEvents: "none",
  whiteSpace: "nowrap",
};

export function Controls({ api, hud }: { api: GameApi; hud: Hud }) {
  const layer = useRef<HTMLDivElement>(null);
  const stick = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const looks = useRef(new Map<number, { x: number; y: number; moved: number; mouse: boolean }>());
  const [knob, setKnob] = useState<{ ox: number; oy: number; kx: number; ky: number } | null>(null);

  const first = hud.view.first;
  const canLock = first && !hud.home?.chest;
  const building = useRef(false);
  building.current = !!hud.home?.building;
  const mouseHeld = useRef(new Set<number>());
  useEffect(() => {
    const el = layer.current!;
    const release = () => {
      if (mouseHeld.current.size) api.cancelMouse(mouseHeld.current.has(0), mouseHeld.current.has(2));
      mouseHeld.current.clear();
    };
    const reset = () => {
      stick.current = null;
      looks.current.clear();
      setKnob(null);
      api.setStick(0, 0);
      release();
      el.classList.remove("is-locked");
      if (document.pointerLockElement === el) document.exitPointerLock();
    };
    const unlock = () => {
      el.classList.toggle("is-locked", document.pointerLockElement === el);
      if (document.pointerLockElement !== el) release();
      else if (building.current) api.look(0, 0); // the ghost goes from the cursor to the centre of the view
    };
    const turn = (e: MouseEvent) => {
      if (canLock && document.pointerLockElement === el) api.look(e.movementX * 0.55, e.movementY * 0.6);
    };
    document.addEventListener("mousemove", turn);
    document.addEventListener("pointerlockchange", unlock);
    window.addEventListener("blur", reset);
    return () => {
      document.removeEventListener("mousemove", turn);
      document.removeEventListener("pointerlockchange", unlock);
      window.removeEventListener("blur", reset);
      reset();
    };
  }, [api, canLock]);

  const down = (e: RPE<HTMLDivElement>) => {
    const el = layer.current!;
    if (e.pointerType === "mouse" && canLock) {
      if (document.pointerLockElement === el) {
        if (building.current) {
          if (e.button === 0) api.build("place");
          else if (e.button === 2) api.build("rotate");
        } else if (e.button === 0 || e.button === 2) {
          mouseHeld.current.add(e.button);
          api.press(e.button === 2 ? "blockDown" : "attackDown");
        }
        return;
      }
      // A rejected capture (e.g. embedded preview) leaves drag-to-look working.
      if (e.button === 0 && el.requestPointerLock) {
        try { el.requestPointerLock()?.catch(() => {}); } catch { /* drag */ }
      }
    }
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
    if (hud.home?.building && e.pointerType === "mouse") {
      if (document.pointerLockElement === layer.current) return;
      api.aimBuild(e.clientX, e.clientY);
    }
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
      const kx = dx * k;
      const ky = dy * k;
      setKnob({ ox: s.ox, oy: s.oy, kx, ky });
      const mag = Math.min(1, dd / R);
      const dead = 0.12;
      const m = mag < dead ? 0 : (mag - dead) / (1 - dead);
      api.setStick(dd > 0 ? (dx / dd) * m : 0, dd > 0 ? (-dy / dd) * m : 0);
      return;
    }
    if (document.pointerLockElement === layer.current) return;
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
    if (e.pointerType === "mouse" && e.type === "pointercancel") {
      api.cancelMouse(mouseHeld.current.has(0), mouseHeld.current.has(2));
      mouseHeld.current.clear();
    } else if (e.pointerType === "mouse" && mouseHeld.current.delete(e.button))
      api.press(e.button === 2 ? "blockUp" : "attackUp");
    const s = stick.current;
    if (s && s.id === e.pointerId) {
      stick.current = null;
      setKnob(null);
      api.setStick(0, 0);
      if (hud.home?.building && e.type !== "pointercancel" && Math.hypot(e.clientX - s.ox, e.clientY - s.oy) < 6)
        api.aimBuild(e.clientX, e.clientY);
    }
    const l = looks.current.get(e.pointerId);
    if (l) {
      looks.current.delete(e.pointerId);
      if (hud.home?.building && l.moved < 6 && e.type !== "pointercancel") {
        // in first person the first click takes the mouse for looking; it places only where the browser refuses that
        if (l.mouse && document.pointerLockElement === layer.current) return;
        api.aimBuild(e.clientX, e.clientY);
        if (l.mouse && e.button === 0) api.build("place");
      } else if (l.mouse && l.moved < 6 && e.type === "pointerup" && document.pointerLockElement !== layer.current) {
        api.press("attackDown");
        api.press("attackUp");
      }
    }
  };

  const btn = (p: Press, release?: Press) => ({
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
  });

  // rock is worked by holding the button, so its press begins on the way down and the click that follows is spent
  const mining = useRef(false);
  const held = btn("workDown", "workUp");
  const work = { ...held, onPointerDown: (e: RPE) => { mining.current = true; held.onPointerDown(e); } };
  const bandages = hud.items.filter((i) => isHeal(i.id)).reduce((n, i) => n + i.count, 0);
  const breath = dodgeBreath(hud.stam);
  const prompt = hud.home?.building || hud.home?.chest || hud.earth?.open ? "" : hud.prompt;
  // the button goes when there is nothing left to work, taking its own release handler with it
  useEffect(() => {
    if (!prompt && mining.current) {
      mining.current = false;
      api.press("workUp");
    }
  }, [prompt, api]);
  useEffect(() => () => { if (mining.current) api.press("workUp"); }, [api]);
  const promptIcon = hud.prompt.startsWith("Talk") ? "speak" : hud.prompt.startsWith("Gather") ? "gather" : /Enter|Leave|Out|door|Gate/i.test(hud.prompt) ? "door" : "hand";

  return (
    <>
      <div ref={layer} className="vm-touch" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} />
      {!hud.home?.chest && <>
        <button className="vm-icon vm-eye" aria-label="First-person view" aria-pressed={first}
          onKeyDown={e => { if (e.code === "Space" || e.code === "Enter") e.stopPropagation(); }}
          onPointerDown={e => { if (e.pointerType === "mouse") e.preventDefault(); }}
          title={`Switch perspective (${keyLabel(codes("perspective")[0])})`} onClick={() => api.setView({ first: !first })}>
          <Eye size={22} aria-hidden />
        </button>
        {first && !(hud.home?.building && !hud.pad) && <div aria-hidden className={`vm-reticle${hud.prompt ? " ready" : ""}${hud.locked ? " locked" : ""}`} />}
      </>}
      {knob ? (
        <div className="vm-stick" style={{ left: knob.ox, top: knob.oy }}>
          <div className="vm-knob" style={{ transform: `translate(${knob.kx}px, ${knob.ky}px)` }} />
        </div>
      ) : (
        <div className={`vm-stick vm-stick-ghost${hud.home?.building ? " is-building" : ""}`} onPointerDown={(e) => { if (e.pointerType !== "mouse") down(e); }}>
          <div className="vm-knob" />
        </div>
      )}
      <div className="vm-prompt-announcement" aria-live="polite" aria-atomic="true">{hud.hold ? prompt.split(" · ")[0] : prompt}</div>
      {!hud.home?.building && !hud.home?.chest && !hud.earth?.open && <div className="vm-cluster">
        {prompt && (
          <button type="button" className={`vm-btn vm-prompt${prompt.length > (hud.hold ? 26 : 34) || hud.note ? " is-long" : ""}${hud.note ? " is-note" : ""}${hud.note === "barred" ? " is-barred" : ""}`} {...(hud.hold || mining.current ? work : {})} onClick={() => { if (mining.current) mining.current = false; else api.press("interact"); }}>
            <Glyph name={promptIcon as "hand"} size={22} />
            <span>{prompt}</span>
            {hud.pad ? <PadGlyph action="interact" /> : <kbd aria-hidden="true">{keyLabel(codes("interact")[0])}</kbd>}
          </button>
        )}
        <button className={`vm-btn vm-attack${hud.charge > 0 ? " is-charging" : ""}${hud.charge > 0.4 ? " is-drawn" : ""}`} {...btn("attackDown", "attackUp")} aria-label="Attack">
          <svg className="vm-charge" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="46" pathLength={1} strokeDasharray={`${hud.charge} 1`} />
          </svg>
          <Glyph name="sword" size={38} />
        </button>
        <button className={`vm-btn vm-dodge${breath ? " is-dim" : ""}`} {...btn("dodge")} aria-label="Dodge">
          <Glyph name="dodge" size={30} />
          {breath && <b style={DODGE_BREATH_CHIP}>{breath}</b>}
        </button>
        <button className={`vm-btn vm-block ${hud.shield ? "" : "is-dim"}`} {...btn("blockDown", "blockUp")} aria-label={blockLabel(hud.shield)}>
          <Glyph name="shield" size={26} />
        </button>
        {hud.ember && (
          <button className={`vm-btn vm-ember ${hud.emberReady ? "" : "is-dim"}`} {...btn("ember")} aria-label={emberLabel(hud.emberReady)}>
            <Glyph name="flame" size={28} />
          </button>
        )}
        <button className={`vm-btn vm-lock ${hud.locked ? "is-on" : ""}`} {...btn("lock")} aria-label="Hold a foe in view" aria-pressed={hud.locked}>
          <Glyph name="target" size={22} />
        </button>
        {hud.steed.has && !hud.inDungeon && (
          <button className={`vm-btn vm-steed ${hud.steed.riding ? "is-on" : ""} ${hud.combat && !hud.steed.riding ? "is-dim" : ""}`} {...btn("steed")} aria-label={hud.steed.riding ? "Get down from your steed" : "Whistle for your steed"} aria-pressed={hud.steed.riding}>
            <Glyph name="steed" size={24} />
          </button>
        )}
        {bandages > 0 && <button className="vm-btn vm-heal" {...btn("heal")} aria-label={`Heal: ${bandages} of ${HEAL_CAP} healing items`}>
          <Glyph name="heal" size={22} />
          <b>{bandages}/{HEAL_CAP}</b>
        </button>}
      </div>}
    </>
  );
}
