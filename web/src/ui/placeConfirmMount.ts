import "./placeConfirm.css";
import { chipFor, chipLayout, isTap, shapeOf, VERDICT_HEX, type Aim, type Rect } from "./placeConfirm";

/**
 * W10: on a touch screen, confirm a wall, a doorway or a floor where it goes. Tapping the ground in build mode aims the ghost;
 * this puts Place, Rotate and a close button beside that tap, coloured as the ghost is and saying why a spot is refused.
 *
 * It presses the build panel's own buttons and reads the panel's own verdict, so what may be built, what it costs and
 * how it is saved are decided in one place, as before. It never appears for a mouse, a key or a pad.
 */
export function mountPlaceConfirm(doc: Document = document): () => void {
  const win = doc.defaultView!;
  const chip = doc.createElement("div");
  chip.className = "vm-place-chip";
  chip.setAttribute("role", "group");
  chip.setAttribute("aria-label", "Confirm placement");
  chip.hidden = true;
  chip.innerHTML = `<p aria-hidden="true"></p><div>
    <button type="button" data-do="rotate" aria-label="Rotate this piece"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5"/></svg></button>
    <button type="button" data-do="place"><svg viewBox="0 0 24 24" aria-hidden="true"><path data-ok d="M5 12.5 10 17.5 19.5 7"/><path data-no d="M6 6 18 18M18 6 6 18"/></svg><span></span></button>
    <button type="button" data-do="close" aria-label="Close placement buttons"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7 17 17M17 7 7 17"/></svg></button></div>`;
  doc.body.append(chip);
  const line = chip.querySelector("p")!;
  const place = chip.querySelector<HTMLButtonElement>('[data-do="place"]')!;
  const label = place.querySelector("span")!;
  const rotate = chip.querySelector<HTMLButtonElement>('[data-do="rotate"]')!;

  const panel = () => doc.querySelector<HTMLElement>(".vm-builder");
  const firstPerson = () => doc.querySelector(".vm-eye")?.getAttribute("aria-pressed") === "true";
  /** the panel's Rotate, Salvage and Place, in that order */
  const actions = () => [...(panel()?.querySelectorAll<HTMLButtonElement>(".vm-build-actions button") ?? [])];
  const boxOf = (el: Element | null): Rect[] => (el ? [el.getBoundingClientRect()] : []);

  function read(): Aim | null {
    const p = panel();
    const [turn, , go] = actions();
    if (!p || !turn || !go) return null;
    const does = go.getAttribute("aria-label") ?? "";
    return {
      valid: p.dataset.valid === "true",
      busy: /, busy$/.test(does),
      removing: does.startsWith("Remove"),
      piece: (turn.getAttribute("aria-label") ?? "").replace(/^Rotate /, "") || "Piece",
      status: p.querySelector(".vm-build-status")?.textContent?.trim() ?? "",
    };
  }

  let at: { x: number; y: number } | null = null;
  let placed: string | undefined;
  let timer = 0;
  let shown = "";

  function close() {
    at = null;
    chip.hidden = true;
    shown = "";
    win.clearInterval(timer);
    timer = 0;
  }
  function draw() {
    const aim = at && read();
    // built or salvaged: the job is done, and the next tap starts the next piece
    if (!at || !aim || panel()!.dataset.pieceCount !== placed) return close();
    const c = chipFor(aim);
    const now = JSON.stringify([c, aim.removing]);
    if (now === shown) return;
    shown = now;
    chip.dataset.verdict = c.verdict;
    chip.style.setProperty("--verdict", VERDICT_HEX[c.verdict]);
    line.textContent = c.line;
    label.textContent = c.action;
    place.disabled = !c.ready;
    place.setAttribute("aria-label", `${c.action} ${aim.piece} here: ${c.line}`);
    rotate.hidden = aim.removing;
    if (!chip.hidden) return; // it stays where it opened: buttons that move get mis-tapped
    chip.hidden = false;
    const sizeAs = (form: "wide" | "tall") => { chip.dataset.form = form; return { w: chip.offsetWidth, h: chip.offsetHeight }; };
    const boxes = (...selectors: string[]) => selectors.flatMap((q) => boxOf(doc.querySelector(q)));
    const spot = chipLayout(at, { wide: sizeAs("wide"), tall: sizeAs("tall") }, { w: win.innerWidth, h: win.innerHeight }, {
      avoid: boxes(".vm-builder", ".vm-eye"),
      quest: boxes(".vm-tracker-head", "#vm-tracker-details"),
      soft: boxes(".vm-vitals", ".vm-topright", ".vm-minimap"),
      shape: shapeOf(aim),
    });
    chip.dataset.form = spot.form;
    chip.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
  }
  function open(x: number, y: number) {
    close();
    placed = panel()?.dataset.pieceCount;
    at = { x, y };
    timer = win.setInterval(draw, 100);
    // the game answers the tap in this same event, and React draws the panel's verdict just after it
    win.requestAnimationFrame(() => win.requestAnimationFrame(draw));
  }

  const fingers = new Map<number, { x0: number; y0: number; x: number; y: number; travelled: number; stick: boolean }>();
  const down = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || !panel() || !(e.target instanceof Element) || !e.target.closest(".vm-touch, .vm-stick-ghost")) return;
    const stick = e.clientX < win.innerWidth * 0.46 && ![...fingers.values()].some((f) => f.stick);
    fingers.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, travelled: 0, stick });
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType === "mouse") { if (at) close(); return; } // the mouse aims by moving
    const f = fingers.get(e.pointerId);
    if (!f) return;
    f.travelled += Math.abs(e.clientX - f.x) + Math.abs(e.clientY - f.y);
    f.x = e.clientX;
    f.y = e.clientY;
    // at eye level turning the head takes the piece with it, away from the tap
    if (at && !f.stick && firstPerson() && !isTap({ ...f, straight: 0 })) close();
  };
  const up = (e: PointerEvent) => {
    const f = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if (!f || e.type === "pointercancel" || !panel()) return;
    if (isTap({ stick: f.stick, travelled: f.travelled, straight: Math.hypot(e.clientX - f.x0, e.clientY - f.y0) })) open(e.clientX, e.clientY);
  };
  const click = (e: MouseEvent) => { if (at && e.target instanceof Element && e.target.closest(".vm-eye")) close(); };
  const press = (e: MouseEvent) => {
    const what = (e.target as Element).closest<HTMLElement>("[data-do]")?.dataset.do;
    const [turn, , go] = actions();
    if (what === "close") return close();
    if (what === "rotate") turn?.click();
    if (what === "place") go?.click();
    win.requestAnimationFrame(draw);
  };

  // capture: the touch layer keeps its own pointers
  doc.addEventListener("pointerdown", down, true);
  doc.addEventListener("pointermove", move, true);
  doc.addEventListener("pointerup", up, true);
  doc.addEventListener("pointercancel", up, true);
  doc.addEventListener("click", click, true);
  chip.addEventListener("click", press);
  win.addEventListener("resize", close);
  return () => {
    close();
    doc.removeEventListener("pointerdown", down, true);
    doc.removeEventListener("pointermove", move, true);
    doc.removeEventListener("pointerup", up, true);
    doc.removeEventListener("pointercancel", up, true);
    doc.removeEventListener("click", click, true);
    win.removeEventListener("resize", close);
    chip.remove();
  };
}
