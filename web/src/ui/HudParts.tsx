import { memo, useEffect, useState } from "react";
import { WornMark } from "./WornMark";
import { lineCount } from "./trackerCount";
import { NEWS_MS } from "./useFold";
import { useMedia } from "./useMedia";

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

/** The player's emblem beside their name: a hooded walker in a bronze ring. The game keeps no face art, so this is one drawn mark for every character. What they wear for a trinket hangs beside it. */
export function Portrait() {
  return (
    <>
    <span className="vm-portrait" aria-hidden="true">
      <svg viewBox="0 0 48 48">
        <path d="M24 5 C13 5 9 15 10 25 C8 32 6 38 4 46 L44 46 C42 38 40 32 38 25 C39 15 35 5 24 5 Z" fill="#2a221a" stroke="#0d0a08" strokeWidth="1.5" />
        <path d="M24 12 C18 12 15.5 18 16 24 C16.5 31 20 35 24 35 C28 35 31.5 31 32 24 C32.5 18 30 12 24 12 Z" fill="#b08a68" />
        <path d="M16 22 C18 15 30 15 32 22 C32 16 29 11 24 11 C19 11 16 16 16 22 Z" fill="#14100c" />
        <path d="M19.5 24.5 h3.4 M25.1 24.5 h3.4" stroke="#1a130d" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M18 29 C20 35 28 35 30 29 C29 33 27 37 24 37 C21 37 19 33 18 29 Z" fill="#3a2a1c" />
      </svg>
    </span>
    <WornMark />
    </>
  );
}

/** Hammer and pick, for the crafting button. */
export const CraftGlyph = memo(function CraftGlyph({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <g {...stroke}>
        <path d="M7 26 L19 12" />
        <path d="M16 7 L25 14 L22 17 L14 10 Z" />
        <path d="M25 26 L13 12" />
        <path d="M6 12 C10 6 16 5 20 7" />
      </g>
    </svg>
  );
});

const TRACKER_KEY = "veyrmarch.quest.open";
/** Landscape phones start with the title alone (a tap opens the rest), so the middle of the screen stays clear. */
export const SHORT_PHONE = "(orientation: landscape) and (max-height: 460px) and (pointer: coarse)";

/** The quest tracker: the current objective's title, its description, and a toggle that folds it to the title alone. The choice is kept on this device. */
export const QuestTracker = memo(function QuestTracker({ title, sub }: { title: string; sub: string }) {
  const [open, setOpen] = useState(() => {
    try {
      const kept = localStorage.getItem(TRACKER_KEY);
      return kept === null ? !window.matchMedia(SHORT_PHONE).matches : kept !== "0";
    } catch {
      return true;
    }
  });
  // a new objective, or a new count in it, is read; then the words step back to the title alone. A player who chose keeps their choice
  const [rest, setRest] = useState(false);
  useEffect(() => {
    setRest(false);
    try {
      if (localStorage.getItem(TRACKER_KEY) !== null) return;
    } catch {
      /* private mode */
    }
    const t = window.setTimeout(() => setRest(true), 14000);
    return () => window.clearTimeout(t);
  }, [title, sub]);
  // a landscape phone opens each new objective for a moment, so where to go is read once, then folds it again
  const phone = useMedia(SHORT_PHONE);
  useEffect(() => {
    try {
      if (!phone || localStorage.getItem(TRACKER_KEY) !== null) return;
    } catch {
      return;
    }
    setOpen(true);
    const t = window.setTimeout(() => setOpen(false), NEWS_MS);
    return () => window.clearTimeout(t);
  }, [phone, title]);
  const shown = open && !rest;
  const count = shown ? null : lineCount(sub);
  const toggle = () => {
    setRest(false);
    if (open && rest) return;
    setOpen(!open);
    try {
      localStorage.setItem(TRACKER_KEY, open ? "0" : "1");
    } catch {
      /* private mode: the choice lasts for this visit */
    }
  };
  return (
    <div className={`vm-objective vm-tracker${open ? "" : " is-collapsed"}${open && rest ? " is-resting" : ""}`}>
      <button type="button" className="vm-tracker-head" aria-expanded={shown} aria-controls={open && sub ? "vm-tracker-details" : undefined} aria-label={`${title}. ${shown ? "Hide" : "Show"} the quest details`} onClick={toggle}>
        <i className="vm-tracker-mark" aria-hidden="true" />
        <b>{title}</b>
        {count && <small className="vm-tracker-count">{count.have}/{count.n}</small>}
        <i className="vm-tracker-chev" aria-hidden="true" />
      </button>
      {open && sub && <span id="vm-tracker-details">{sub}</span>}
    </div>
  );
});
