import { useEffect, useState } from "react";
import { usePanelFocus } from "./usePanelFocus";

/**
 * The player key as a square to scan, so a character begun on the television carries on on a phone without typing a
 * hundred characters. Drawn on this device. The key sits after the `#`, which browsers do not send to any server.
 */
export function KeyQr({ playerKey, close }: { playerKey: string; close: () => void }) {
  const [path, setPath] = useState<{ d: string; n: number } | null>(null);
  const ref = usePanelFocus<HTMLButtonElement>();
  useEffect(() => {
    let alive = true;
    void import("qrcode-generator").then(({ default: qrcode }) => {
      const qr = qrcode(0, "M");
      qr.addData(`${location.origin}/#key=${playerKey}`);
      qr.make();
      const n = qr.getModuleCount();
      let d = "";
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
      if (alive) setPath({ d, n });
    });
    return () => { alive = false; };
  }, [playerKey]);
  return (
    <div className="vm-qr" role="dialog" aria-modal="true" aria-label="Carry on on your phone">
      <div className="vm-qr-card">
        <h2>Carry on on your phone</h2>
        {path ? <svg viewBox={`-4 -4 ${path.n + 8} ${path.n + 8}`} role="img" aria-label="Code to scan"><rect x={-4} y={-4} width={path.n + 8} height={path.n + 8} fill="#fff" /><path d={path.d} fill="#000" shapeRendering="crispEdges" /></svg> : <p>Drawing the code…</p>}
        <p>Point your phone's camera at this. Anyone who scans it can play as you, so do not show it on a stream.</p>
        <button ref={ref} className="vm-mbtn primary" onClick={close}>Close</button>
      </div>
    </div>
  );
}
