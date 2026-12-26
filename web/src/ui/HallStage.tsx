import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { PersonId } from "../game/cast";
import type { GameApi } from "../game/Game";
import { padFrame } from "../input/pad";
import { usePad } from "../input/usePad";
import { STICK_TURN, Turntable, clampZoom, wheelZoom } from "./turntable";

/** a press that strays no further than this, in pixels, is a tap and not a turn */
const TAP = 6;

/**
 * Creation and the saved-character list, over the hall. On the part no panel covers a drag turns the person in front,
 * the wheel or two fingers zoom, and a tap says who was tapped; the hall is told how close to stand and where there is room.
 * With a controller the right stick turns, and everything else is a button on the panel.
 */
export function HallStage({ api, className = "", empty = false, onTap, children }: {
  api: GameApi; className?: string; empty?: boolean; onTap?: (id: PersonId) => void; children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const tap = useRef<{ x: number; y: number } | null>(null);
  const [table] = useState(() => new Turntable());
  const [zoom, setZoom] = useState(0);
  const [free, setFree] = useState<[number, number, number, number] | null>(null);

  useLayoutEffect(() => {
    const el = root.current!, panel = el.querySelector(".vm-creator-panel")!, head = panel.querySelector(".vm-panel-head")!;
    const measure = () => {
      const all = el.getBoundingClientRect(), box = panel.getBoundingClientRect(), top = head.getBoundingClientRect().bottom;
      const view = el.querySelector(".vm-view")?.getBoundingClientRect();
      // the panel stands at the left, or lies along the bottom with its heading left up over the hall
      setFree(top < box.top ? [0, top / all.height, 1, box.top / all.height]
        // the view buttons are at the foot of the hall, or on a small screen in the heading's row, where they take nothing
        : [box.right / all.width, 0, 1, view && view.left > box.right ? view.top / all.height : 1]);
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    sizes.observe(panel);
    return () => sizes.disconnect();
  }, [empty]);

  useEffect(() => {
    if (free) api.viewPreview(zoom, free);
  }, [api, zoom, free]);

  useEffect(() => {
    const el = root.current!;
    // not React's onWheel, which may not stop a trackpad pinch from zooming the page
    const onWheel = (e: WheelEvent) => {
      if (e.target !== el) return;
      e.preventDefault();
      // a pinch comes as Ctrl and the wheel, in much smaller steps
      setZoom((z) => wheelZoom(z, e.ctrlKey ? e.deltaY * 8 : e.deltaY));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const pad = usePad();
  useEffect(() => {
    if (!pad || empty) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const { rx } = padFrame();
      if (rx) api.spinPreview(rx * STICK_TURN * Math.min(0.05, (now - last) / 1000));
      last = now;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [api, pad, empty]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    // the panel and the buttons are inside this box: only the open hall itself turns
    if (e.target !== e.currentTarget || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    tap.current = e.isPrimary ? { x: e.clientX, y: e.clientY } : null;
    table.down({ id: e.pointerId, x: e.clientX, y: e.clientY });
  };
  const move = (e: PointerEvent) => {
    const t = tap.current;
    if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) > TAP) tap.current = null;
    const by = table.move({ id: e.pointerId, x: e.clientX, y: e.clientY });
    if (!by) return;
    if (by.turn && !tap.current) api.spinPreview(by.turn);
    if (by.zoom) setZoom((z) => clampZoom(z + by.zoom));
  };
  const up = (e: PointerEvent) => {
    table.up(e.pointerId);
    const t = tap.current;
    tap.current = null;
    const id = t && onTap && api.personAt(t.x, t.y);
    if (id) onTap(id);
  };
  const cancel = (e: PointerEvent) => {
    table.up(e.pointerId);
    tap.current = null;
  };

  return (
    <div ref={root} className={`vm-creator ${className}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
      {children}
      {!empty && (
        <div className="vm-view" role="group" aria-label="View">
          <button className={zoom === 0 ? "on" : ""} aria-pressed={zoom === 0} onClick={() => setZoom(0)}>
            Figure
          </button>
          <button className={zoom === 1 ? "on" : ""} aria-pressed={zoom === 1} onClick={() => setZoom(1)}>
            Face
          </button>
        </div>
      )}
      {!empty && <p className="vm-turn">{pad ? "Right stick turns" : "Drag to turn"}</p>}
    </div>
  );
}
