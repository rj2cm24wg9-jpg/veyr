// The report on screen, drawn with plain DOM so that it still works when the game or React has stopped.
import qrcode from "qrcode-generator";
import { codeText } from "./report";

export type Panel = { close: () => void; scroll: (lines: number) => void };

export function showPanel(report: string, o: { stopped: boolean; onClose: () => void }): Panel {
  const root = document.createElement("div");
  root.className = "vm-diag";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Diagnostics");
  // above the game and its menus; kept in from the edges a television may cut off
  root.style.cssText = "position:fixed;inset:0;z-index:100000;background:#14100d;color:#e8dcc4;box-sizing:border-box;padding:6vh 6vw;display:flex;flex-direction:column;gap:2vh;font:max(12px,2.1vh)/1.35 ui-monospace,Consolas,monospace";
  const head = document.createElement("strong");
  head.style.fontSize = "1.4em";
  head.textContent = o.stopped ? "The game stopped. Your last save is kept." : "Diagnostics";
  const hint = document.createElement("div");
  hint.style.opacity = "0.8";
  hint.textContent = `${o.stopped ? "A: start again." : "B: close."} Up and down: scroll. Photograph this screen, or scan the code with a phone.`;
  const body = document.createElement("div");
  body.style.cssText = "flex:1;min-height:0;display:flex;flex-wrap:wrap;gap:3vw";
  const text = document.createElement("pre");
  text.style.cssText = "flex:1 1 20em;margin:0;min-height:0;max-height:100%;overflow:auto;white-space:pre-wrap;word-break:break-word";
  text.textContent = report;
  body.append(text);
  try {
    const qr = qrcode(0, "L");
    qr.addData(codeText(report));
    qr.make();
    const box = document.createElement("div");
    box.className = "vm-diag-code";
    box.style.cssText = "align-self:flex-start;width:min(62vh,38vw);background:#fff;line-height:0";
    box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
    body.append(box);
  } catch {
    /* the text is still there */
  }
  const button = document.createElement("button");
  button.textContent = o.stopped ? "Start again" : "Close diagnostics";
  button.style.cssText = "align-self:flex-start;min-height:44px;min-width:12em;font:inherit;color:#14100d;background:#c9a05a;border:0;border-radius:4px";
  button.addEventListener("click", o.onClose);
  root.append(head, hint, body, button);
  document.body.append(root);
  return {
    close: () => root.remove(),
    scroll: (lines) => (text.scrollTop += lines * 24),
  };
}
