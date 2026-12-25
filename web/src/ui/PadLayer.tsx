import { useEffect, useRef, useState } from "react";
import type { GameApi, Hud } from "../game/Game";
import { LB, PAD_ACTIONS, PadReturn, SHIFT, padActions, padCode, padFrame, pollPad, setInputMethod } from "../input/pad";
import { PadMenu } from "../input/padMenu";
import { PadPlay, type PadUi } from "../input/padPlay";
import { padPrompts } from "../input/padPrompts";
import { isXbox } from "../input/platform";
import { usePad, usePlatform } from "../input/usePad";
import { PadButton } from "./PadGlyph";
import { PadKeyboard } from "./PadKeyboard";

/** Set while the binding editor waits for a button: that press belongs to it, not to the menu. */
export const padCapture: { take: ((code: number) => void) | null } = { take: null };

/**
 * The controller's one loop: reads it once a frame and gives the buttons to the open menu, or else to play.
 * Also follows which device the player is using, so prompts change with it, and says when a controller goes.
 */
export function PadLayer({ api, hud, open }: { api: GameApi | null; hud: Hud | null; open: PadUi["open"] }) {
  const now = useRef({ api, hud, open });
  now.current = { api, hud, open };
  const [field, setField] = useState<HTMLInputElement | null>(null);
  const [lost, setLost] = useState(false);
  const [layer, setLayer] = useState(false);
  const [leaves, setLeaves] = useState(false);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let play: PadPlay | null = null;
    let playApi: GameApi | null = null;
    let captured = false;
    let wasLayer = false;
    let wasLeaves = false;
    let marked = false;
    const menu = new PadMenu(setField);
    const back = new PadReturn();
    if (isXbox()) setInputMethod("pad");
    // asks Edge on Xbox for the buttons themselves rather than its own cursor; browsers without it ignore this
    try { (navigator as Navigator & { gamepadInputEmulation?: string }).gamepadInputEmulation = "gamepad"; } catch { /* read-only there */ }
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000));
      last = t;
      const f = pollPad();
      const { api, hud } = now.current;
      if (f.lost) {
        play?.release();
        // on a television there may be nothing else to press, so the game waits rather than play on alone
        if (isXbox() || hud?.pad) {
          // in play the game pauses, and the next press carries on; in a menu that press could buy or close something
          if (hud?.mode !== "play") back.lose();
          setLost(true);
          if (hud?.mode === "play") api?.press("pause");
        }
      }
      if (!f.on && !f.lost) {
        // no controller: a phone or a keyboard player pays for nothing more than this
        if (marked) menu.clear();
        marked = false;
        return;
      }
      marked = true;
      if (f.pressed.length || Math.hypot(f.lx, f.ly) > 0.4 || Math.hypot(f.rx, f.ry) > 0.4) {
        setInputMethod("pad");
        setLost(false);
      }
      if (back.take(f)) return;
      const using = hud?.pad ?? isXbox();
      if (padCapture.take && f.on) {
        if (f.pressed.length || f.released.length) captured = true;
        // LB waits for its partner; let go alone, it is itself
        const b = f.pressed.find((x) => x !== LB);
        const take = padCapture.take;
        if (b !== undefined) take(f.down.has(LB) ? SHIFT + b : b);
        else if (f.released.includes(LB) && !f.down.size) take(LB);
        return;
      }
      if (captured) { captured = f.down.size > 0; return; }
      const hint = document.querySelector(".vm-hint-overlay");
      if (hint && f.pressed.length) {
        hint.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        return;
      }
      const inMenu = menu.step(f, dt, using || f.pressed.length > 0);
      if (menu.leaves !== wasLeaves) setLeaves((wasLeaves = menu.leaves));
      if (!api || !hud) return;
      // the chosen hero turns with the right stick, as by dragging
      if (inMenu && f.rx && document.querySelector(".vm-select")) api.spinPreview(f.rx * dt * 3);
      if (playApi !== api) {
        play = new PadPlay(api, { open: (what) => now.current.open(what) });
        playApi = api;
      }
      const live = f.on && !inMenu && hud.mode === "play" && !hud.home?.chest;
      play!.step(f, hud, dt, live);
      const show = live && f.down.has(LB);
      if (show !== wasLayer) setLayer((wasLayer = show));
    };
    raf = requestAnimationFrame(tick);
    const key = (e: KeyboardEvent) => { if (!e.isTrusted) return; back.clear(); setInputMethod("keys"); setLost(false); };
    const pointer = (e: PointerEvent) => { if (!e.isTrusted) return; back.clear(); setInputMethod(e.pointerType === "touch" ? "touch" : "keys"); setLost(false); };
    // a mouse only counts once it is really moved: some browsers send a stray move when the page changes under it
    const mouse = (e: MouseEvent) => { if (e.isTrusted && Math.hypot(e.movementX, e.movementY) > 6 && padFrame().down.size === 0) setInputMethod("keys"); };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", pointer, true);
    window.addEventListener("mousemove", mouse, true);
    return () => {
      cancelAnimationFrame(raf);
      play?.release();
      menu.clear();
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("mousemove", mouse, true);
    };
  }, []);

  const pad = usePad();
  return (
    <>
      {field && <PadKeyboard field={field} close={() => setField(null)} />}
      {lost && <div className="vm-pad-lost" role="alert"><b>Controller disconnected</b><span>Turn it back on and press a button to carry on.</span></div>}
      {pad && layer && (
        <div className="vm-pad-layer" aria-hidden="true">
          {padActions.filter((a) => padCode(a) >= SHIFT).map((a) => <span key={a}><PadButton code={padCode(a) - SHIFT} /> {PAD_ACTIONS[a][1]}</span>)}
        </div>
      )}
      {pad && hud && !field && <PadHints hud={hud} leaves={leaves} />}
    </>
  );
}

/** What the buttons do here and now, along the bottom of the television. */
function PadHints({ hud, leaves }: { hud: Hud; leaves: boolean }) {
  const xbox = usePlatform() === "xbox";
  if (!xbox) return null;
  const { menu, prompts } = padPrompts(hud, leaves);
  return (
    <div className={menu ? "vm-pad-hints is-menu" : "vm-pad-hints"} aria-hidden="true">
      {prompts.map(({ text, codes }) => <span key={text}>{codes.map((c) => <PadButton key={c} code={c} />)} {text}</span>)}
    </div>
  );
}
