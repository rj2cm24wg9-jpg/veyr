import type { CSSProperties } from "react";
import { PadButton } from "../PadGlyph";
import { showSubLook, subLook } from "./subtitleLook";
import "./subtitles.css";

// the kept choice applies from the first line, before Settings is ever opened
if (typeof document !== "undefined") showSubLook(subLook(), document.documentElement.dataset);

/** A line called out during play, with who is saying it when a boss is up. */
export function BossLine({ line, speaker }: { line: { text: string; at: number; ms: number }; speaker?: string }) {
  return (
    <div className="vm-bossline" role="status" key={line.at} style={{ "--sub-ms": `${line.ms}ms` } as CSSProperties}>
      <p>{speaker && <b>{speaker}</b>}“{line.text}”</p>
    </div>
  );
}

/** What to do next, under a finished line. A and B are the menu buttons: they do not move when play buttons are rebound. */
export function TalkHint({ more, choices, pad }: { more: boolean; choices: boolean; pad: boolean }) {
  if (more) return pad ? <><PadButton code={0} /> to continue</> : <>Tap to continue</>;
  if (choices) return pad ? <><PadButton code={0} /> Choose a reply</> : <>Choose a reply</>;
  return pad ? <><PadButton code={1} /> to close</> : <>Tap to close</>;
}
