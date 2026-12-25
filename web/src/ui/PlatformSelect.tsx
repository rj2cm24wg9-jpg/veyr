import { useEffect, useRef, useState } from "react";
import type { GameApi } from "../game/Game";
import { CONSOLES, CONSOLE_LABEL, choosePlatform, chooseConsole, recommend, type Console, type Platform } from "../input/platform";
import { padFrame, setInputMethod } from "../input/pad";
import { Glyph } from "./icons";
import { PadButton } from "./PadGlyph";
import { platformPadGuide } from "./platformPadGuide";

const CONSOLE_NOTE: Record<Console, string> = { seriesx: "High detail", seriess: "Balanced", one: "Smoothest" };

/** Asked once, on the first visit: how this device plays. Settings can change it at any time. */
export function PlatformSelect({ api }: { api: GameApi }) {
  const [asked, setAsked] = useState(false);
  const [best, setBest] = useState<Platform>(() => recommend({ ua: navigator.userAgent, coarse: matchMedia("(pointer: coarse)").matches, pad: padFrame().on }));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // a controller only shows itself once a button is pressed, so the suggestion can still change
    const t = setInterval(() => setBest(recommend({ ua: navigator.userAgent, coarse: matchMedia("(pointer: coarse)").matches, pad: padFrame().on })), 500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { box.current?.querySelector<HTMLElement>("[data-pad-first]")?.focus({ preventScroll: true }); }, [asked]);
  const choose = (p: Platform) => {
    if (p === "xbox") setInputMethod("pad");
    choosePlatform(p, api);
  };
  const tag = (p: Platform) => (best === p ? <em className="vm-plat-best">Suggested for this device</em> : null);
  const guide = platformPadGuide(best);
  const describedBy = guide ? "vm-plat-guide" : undefined;
  return (
    <div className="vm-platform" role="dialog" aria-modal="true" aria-labelledby="vm-plat-title" aria-describedby={describedBy} ref={box}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const stops = [...e.currentTarget.querySelectorAll<HTMLElement>("button")];
        const at = stops.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
      }}>
      <div className="vm-wordmark">VEYRMARCH</div>
      <h2 id="vm-plat-title">{asked ? "Which Xbox is this?" : "How are you playing?"}</h2>
      {guide && <p id="vm-plat-guide"><span aria-hidden="true"><PadButton code={0} /></span> {guide}</p>}
      {asked ? (
        <>
          <div className="vm-plat-row is-three">
            {CONSOLES.map((c, i) => (
              <button key={c} type="button" className="vm-plat-card is-small" aria-describedby={describedBy} data-pad-first={i === 1 ? "" : undefined} onClick={() => { choose("xbox"); chooseConsole(c, api); }}>
                <b>{CONSOLE_LABEL[c]}</b>
                <span>{CONSOLE_NOTE[c]}</span>
              </button>
            ))}
          </div>
          <p>This sets the starting graphics. The browser cannot tell the consoles apart.</p>
          <button type="button" className="vm-plat-other" aria-label="Back" aria-describedby={describedBy} onClick={() => setAsked(false)}>Back</button>
        </>
      ) : (
        <>
          <div className="vm-plat-row">
            <button type="button" aria-label={`Play on Mobile${best === "mobile" ? ", suggested for this device" : ""}`} aria-describedby={describedBy} className={`vm-plat-card${best === "mobile" ? " is-best" : ""}`} data-pad-first={best === "mobile" ? "" : undefined} onClick={() => choose("mobile")}>
              <span className="vm-plat-art" aria-hidden="true"><Glyph name="hand" size={44} /></span>
              <b>Play on Mobile</b>
              <span>Touch controls and a compact screen, for iPhone and iPad.</span>
              {tag("mobile")}
            </button>
            <button type="button" aria-label={`Play on Xbox${best === "xbox" ? ", suggested for this device" : ""}`} aria-describedby={describedBy} className={`vm-plat-card${best === "xbox" ? " is-best" : ""}`} data-pad-first={best !== "mobile" ? "" : undefined} onClick={() => setAsked(true)}>
              <span className="vm-plat-art" aria-hidden="true"><PadButton code={3} /><PadButton code={2} /><PadButton code={1} /><PadButton code={0} /></span>
              <b>Play on Xbox</b>
              <span>Full controller play, with a larger screen layout for your television.</span>
              {tag("xbox")}
            </button>
          </div>
          <button type="button" aria-describedby={describedBy} className={`vm-plat-other${best === "desktop" ? " is-best" : ""}`} onClick={() => choose("desktop")}>At a computer, with keyboard and mouse</button>
          <p>Your characters and worlds are the same either way. Change this in Settings whenever you like.</p>
        </>
      )}
    </div>
  );
}
