import { useLayoutEffect, useRef, useState } from "react";
import type { Chart, ChartMark } from "../game/data/chart";
import { mapPoint, paintMap } from "./mapPaint";

type Kind = ChartMark["k"] | "me";
const labels: Record<Kind, string> = {
  me: "You", goal: "Objective", way: "Way on", npc: "Person", shop: "Shop", shrine: "Shrine found", ally: "Companion",
};
const rank: Record<Kind, number> = { me: 0, goal: 1, way: 2, shrine: 3, shop: 4, npc: 5, ally: 6 };
/** "Shrine found: …" — the one format canvas notes and pin labels share. */
const pinLabel = (k: Kind, label: string) => `${labels[k]}: ${label}`;
const pinClass = (k: Kind) => `vm-chart-pin ${k}`;
const pinStyle = (x: number, y: number) => ({ left: x, top: y });
const order = (Object.keys(rank) as Kind[]).sort((a, b) => rank[a] - rank[b]);
const symbol: Record<Kind, React.ReactNode> = {
  me: <path d="m8 2 5 11-5-2-5 2Z" fill="currentColor" />,
  goal: <><path d="m8 1 6 7-6 7-6-7Z" /><path d="m8 5 2.5 3L8 11 5.5 8Z" fill="currentColor" /></>,
  way: <path d="M3 14V8a5 5 0 0 1 10 0v6M1.5 14h13M5.7 14V8a2.3 2.3 0 0 1 4.6 0v6" />,
  shrine: <path d="M8 2c1 3.5 3.7 4.4 3.7 7a3.7 3.7 0 0 1-7.4 0C4.3 7 6 6 8 2ZM3 14h10" />,
  npc: <><circle cx="8" cy="5" r="2.4" /><path d="M3.4 14v-1.5a4.6 4.6 0 0 1 9.2 0V14Z" /></>,
  shop: <path d="M3 7.5V14h10V7.5M6 14v-3.7h4V14M2 7.5l1.5-4.3h9L14 7.5ZM6.5 3.2 6 7.5m3.5-4.3.5 4.3" />,
  ally: <><circle cx="5.5" cy="5.5" r="2" /><path d="M2 13v-1a3.5 3.5 0 0 1 7 0v1Zm8-9.5a2 2 0 0 1 0 4m1.4 1.2a3.5 3.5 0 0 1 2.6 3.4v.9h-2.5" /></>,
};

function Seal({ kind, yaw }: { kind: Kind; yaw?: number }) {
  const sealStyle = yaw ? { transform: `rotate(${yaw}rad)` } : undefined;
  return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" style={sealStyle}>{symbol[kind]}</svg>;
}

function layOut(c: Chart, size: { w: number; h: number; dpr: number }) {
  const marks = [{ ...c.me, k: "me" as const, label: "Your position" }, ...c.marks];
  const used: { x: number; y: number }[] = [];
  const totals = new Map<string, number>();
  const maxX = size.w - 21;
  const maxY = size.h - 21;
  return marks.sort((a, b) => rank[a.k] - rank[b.k]).map((mark) => {
    const { k, label, x: markX, z: markZ } = mark;
    const [ax, ay] = mapPoint(c.zone, size, markX, markZ);
    let x = ax;
    let y = ay;
    const overlaps = (px: number, py: number) => used.some((p) => (p.x - px) ** 2 + (p.y - py) ** 2 < 36 ** 2);
    if (overlaps(x, y)) {
      for (let n = 1; n <= 64; n++) {
        const r = 14 * Math.sqrt(n);
        const tx = ax + r * Math.cos(n * 2.4);
        const ty = ay + r * Math.sin(n * 2.4);
        if (tx < 21 || ty < 21 || tx > maxX || ty > maxY || overlaps(tx, ty)) continue;
        x = tx;
        y = ty;
        break;
      }
    }
    used.push({ x, y });
    const key = `${k}:${label}`;
    const run = (totals.get(key) ?? 0) + 1;
    totals.set(key, run);
    return { ...mark, id: `${key}:${run}`, ax, ay, x, y };
  });
}

export function PaintedMap({ chart }: { chart: Chart }) {
  const field = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [{ w, h, dpr }, setSize] = useState({ w: 0, h: 0, dpr: 1 });
  const [hover, setHover] = useState<string>();
  const [focus, setFocus] = useState<string>();
  const [selection, setSelection] = useState<string>();
  const { zone, survey, name, marks, explored, goalElsewhere, alliesElsewhere, lands, me } = chart;
  const size = { w, h, dpr };
  const sized = w && h;

  useLayoutEffect(() => {
    const node = field.current!;
    const measure = () => {
      const next = { w: node.clientWidth, h: node.clientHeight, dpr: Math.min(window.devicePixelRatio || 1, 2) };
      setSize((prev) => prev.w === next.w && prev.h === next.h && prev.dpr === next.dpr ? prev : next);
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(node);
    window.addEventListener("resize", measure);
    return () => { resize.disconnect(); window.removeEventListener("resize", measure); };
  }, []);

  useLayoutEffect(() => {
    if (sized && canvas.current) paintMap(canvas.current, zone, survey, size);
  }, [zone, survey, w, h, dpr]);

  const pins = sized ? layOut(chart, size) : [];
  const inspectId = hover ?? focus ?? selection;
  let inspected: (typeof pins)[number] | undefined;
  const leaders: typeof pins = [];
  for (const pin of pins) {
    if (pin.id === inspectId && !inspected) inspected = pin;
    if (pin.ax !== pin.x || pin.ay !== pin.y) leaders.push(pin);
  }
  let goalLabel: string | undefined;
  const present = new Set<Kind>();
  const notes: string[] = [];
  for (const { k, label } of marks) {
    if (k === "goal" && !goalLabel) goalLabel = label;
    present.add(k);
    notes.push(pinLabel(k, label));
  }
  const kinds = order.filter((k) => k === "me" || present.has(k));
  const legend = kinds.map((k) => ({ k, label: labels[k] }));
  const inspectHead = inspected ? labels[inspected.k] : "Survey notes";
  const inspectText = inspected ? inspected.label : "Hover, tap, or focus a pin to inspect it.";
  const mapLabel = `Map of ${name}. You are marked with an arrow. ${notes.join(". ")}`;
  const exploredNote = `${explored}% explored`;
  const allyNotes = alliesElsewhere.map(({ name: allyName, land }) => ({ allyName, note: `in ${land}` }));
  const goalElseNote = goalElsewhere ? `in ${goalElsewhere}` : undefined;
  const pinRows = pins.map(({ id, k, label, x, y }) => ({
    id, k, className: pinClass(k), style: pinStyle(x, y),
    ariaLabel: pinLabel(k, label), pressed: selection === id,
    yaw: k === "me" ? me.yaw : undefined,
  }));
  const leaderRows = leaders.map(({ id, ax, ay, x, y }) => ({ id, x1: ax, y1: ay, x2: x, y2: y }));
  const landRows = lands.map(({ id, here, visited, name: landName }) => ({
    id,
    landClass: [here && "here", !visited && "unseen"].filter(Boolean).join(" "),
    current: here ? "location" as const : undefined,
    label: visited ? landName : "Not yet reached",
  }));
  return (
    <section className="vm-chart" aria-label="Survey chart">
      <div className="vm-chart-caption">
        <h3 className="vm-chart-name">{name}</h3>
        <span className="vm-chart-progress">{exploredNote}</span>
      </div>
      <div className="vm-chart-field" ref={field}>
        <canvas ref={canvas} className="vm-chart-cv" role="img" aria-label={mapLabel} />
        <svg className="vm-chart-leaders" aria-hidden="true">
          {leaderRows.map(({ id, x1, y1, x2, y2 }) => <line key={id} x1={x1} y1={y1} x2={x2} y2={y2} />)}
        </svg>
        {pinRows.map(({ id, k, className, style, ariaLabel, pressed, yaw }) => (
          <button key={id} type="button" className={className}
            style={style} aria-label={ariaLabel}
            aria-pressed={pressed}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") setHover(id); }}
            onPointerLeave={() => setHover(undefined)}
            onFocus={() => setFocus(id)} onBlur={() => setFocus(undefined)}
            onClick={() => setSelection((old) => old === id ? undefined : id)}>
            <i><Seal kind={k} yaw={yaw} /></i>
          </button>
        ))}
      </div>
      <div className="vm-chart-inspect">
        <b>{inspectHead}</b><span>{inspectText}</span>
      </div>
      <div className="vm-chart-key" role="group" aria-label="Map legend">
        {legend.map(({ k, label }) => <span key={k}><i className={k}><Seal kind={k} /></i>{label}</span>)}
      </div>
      {goalLabel && <p className="vm-chart-note"><b>Objective:</b> {goalLabel}</p>}
      {goalElseNote && <p className="vm-chart-note"><b>Objective:</b> {goalElseNote}</p>}
      {allyNotes.map(({ allyName, note }) => <p className="vm-chart-note" key={allyName}><b>{allyName}:</b> {note}</p>)}
      <ol className="vm-lands" aria-label="Lands">
        {landRows.map(({ id, landClass, current, label }) => (
          <li key={id} data-zone={id} className={landClass} aria-current={current}>{label}</li>
        ))}
      </ol>
    </section>
  );
}
