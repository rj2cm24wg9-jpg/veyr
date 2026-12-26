import { useEffect, useRef, useState } from "react";
import type { GameApi } from "../game/Game";
import { probeGpu } from "../game/engine/gfx";
import { createStall, reportLine } from "./stall";

/** A test may shorten the wait; players cannot reach this from a link. */
const limit = () => (window as { __veyrStallMs?: number }).__veyrStallMs;

/**
 * No loading screen is left to spin for ever: whatever it is waiting on (the realm, the save on this device, a world
 * or a zone), after a while the player is offered a fresh start, and told where it stopped. A place can be given up
 * instead: they stay where they were, and it goes on arriving behind them.
 * Drawn as a `.vm-qr` box so that a controller can work it.
 */
export function StallGuard({ api }: { api: GameApi | null }) {
  const [stuck, setStuck] = useState("");
  const [exit, setExit] = useState<string | null>(null);
  const game = useRef(api);
  game.current = api;
  const stall = useRef(createStall(limit()));
  useEffect(() => {
    let frames = 0;
    let fps = 0;
    let raf = 0;
    const count = () => {
      frames++;
      raf = requestAnimationFrame(count);
    };
    raf = requestAnimationFrame(count);
    let last = performance.now();
    let gpu: string | null = null;
    const timer = setInterval(() => {
      const now = performance.now();
      fps = Math.round((frames * 10000) / Math.max(1, now - last)) / 10;
      frames = 0;
      last = now;
      const el = document.querySelector(".vm-loading, .vm-wait, [data-wait]");
      const meter = el?.querySelector(".vm-loading-meter")?.textContent?.trim();
      const stage = el ? [el.getAttribute("data-wait") ?? el.getAttribute("aria-label") ?? "Loading", meter].filter(Boolean).join(" ") : null;
      const seconds = stall.current.see(now, stage);
      if (seconds === null) return setStuck("");
      const shell = (window as { __veyrXbox?: { shell?: string; model?: string } }).__veyrXbox;
      gpu ??= probeGpu();
      setExit(game.current?.loadingExit() ?? null);
      setStuck(reportLine({ stage: stage!, seconds, fps, gpu, shell: shell?.shell ?? "", model: shell?.model ?? "" }));
    }, 1000);
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(raf);
    };
  }, []);
  if (!stuck) return null;
  return (
    <div className="vm-qr" role="alertdialog" aria-label="Loading is taking too long">
      <div className="vm-qr-card">
        <h2>This is taking too long</h2>
        <p>{exit ? "The place you are going to has not arrived. You can leave it for now and try again later." : "Your saves are not touched by starting again."} If it stops here again, photograph this screen.</p>
        <p className="vm-sub">{stuck}</p>
        <p className="vm-sub">If a button does nothing, hold it for a second.</p>
        {exit && (
          <button key="exit" className="vm-mbtn primary" data-pad-first autoFocus onClick={() => (game.current?.leaveLoading(), setStuck(""))}>
            {exit}
          </button>
        )}
        <button key="again" className={exit ? "vm-mbtn" : "vm-mbtn primary"} autoFocus={!exit} onClick={() => location.reload()}>
          Start again
        </button>
        <button className="vm-mbtn" aria-label="Back" onClick={() => (stall.current.wait(performance.now()), setStuck(""))}>
          Keep waiting
        </button>
      </div>
    </div>
  );
}
