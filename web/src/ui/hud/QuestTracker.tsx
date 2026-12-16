import { memo, useEffect, useRef, useState } from "react";

const KEY = "veyrmarch.hud.quest";
const read = () => {
  try {
    return localStorage.getItem(KEY) === "open";
  } catch {
    return false;
  }
};

/** "0/2" at the end of a sub line is progress; it is lifted into the collapsed row. */
const PROGRESS = /\s*[·•-]?\s*(\d+\s*\/\s*\d+)\s*$/;

/** The active objective as one slim row. Tap to read the rest; a new objective opens itself for a few seconds. */
export const QuestTracker = memo(function QuestTracker({ title, sub, bearing, dist }: { title: string; sub: string; bearing: number | null; dist: number }) {
  const [open, setOpen] = useState(read);
  const [peek, setPeek] = useState(false);
  const last = useRef(title);
  useEffect(() => {
    if (last.current === title) return;
    last.current = title;
    setPeek(true);
    const t = setTimeout(() => setPeek(false), 5500);
    return () => clearTimeout(t);
  }, [title]);
  const toggle = () => {
    const next = !(open || peek);
    setOpen(next);
    setPeek(false);
    try {
      localStorage.setItem(KEY, next ? "open" : "closed");
    } catch {
      /* private mode */
    }
  };
  if (!title) return null;
  const m = PROGRESS.exec(sub);
  const progress = m ? m[1].replace(/\s/g, "") : "";
  const detail = m ? sub.slice(0, m.index) : sub;
  const expanded = open || peek;
  const metres = dist > 3 ? `${Math.round(dist)} m` : "";
  return (
    <button type="button" className={`vm-quest${expanded ? " is-open" : ""}${peek ? " is-new" : ""}`} aria-expanded={expanded} aria-label={`Quest: ${title}. ${sub}`} onClick={toggle}>
      <span className="vm-quest-mark" aria-hidden="true">
        {bearing === null ? "◆" : <svg viewBox="0 0 16 16" width="1em" height="1em" style={{ transform: `rotate(${bearing}rad)` }}><path d="M8 1.5 L12.5 12 L8 9.6 L3.5 12 Z" fill="currentColor" /></svg>}
      </span>
      <span className="vm-quest-text">
        <b>{title}</b>
        {detail && <span className="vm-quest-sub">{detail}</span>}
      </span>
      {(progress || metres) && (
        <span className="vm-quest-meta">
          {progress && <em>{progress}</em>}
          {metres && <small>{metres}</small>}
        </span>
      )}
      <span className="vm-quest-chev" aria-hidden="true" />
    </button>
  );
});
