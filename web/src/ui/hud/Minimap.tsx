import { useEffect, useRef } from "react";
import type { Hud } from "../../game/Game";

const RADAR_COLOR: Record<string, string> = { m: "#d8473a", e: "#ff8a3a", b: "#ff3a2a", a: "#b9a98a", n: "#e7c35a", s: "#7fc4e8", p: "#c9b8ff", f: "#7fe08a", o: "#ffd66a" };

/** A round minimap that turns with the camera: foes, people, shrines, roads out and the goal. Tapping it opens the map. */
export function Minimap({ radar, camYaw, busy, onOpen }: { radar: Hud["radar"]; camYaw: number; busy: boolean; onOpen: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !radar) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = cv.clientWidth || 100;
    if (cv.width !== Math.round(size * dpr)) cv.width = cv.height = Math.round(size * dpr);
    const g = cv.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    const c = size / 2;
    const k = (c - 7) / radar.r;
    g.beginPath();
    g.arc(c, c, c - 1.5, 0, Math.PI * 2);
    g.fillStyle = "rgba(16,13,10,0.66)";
    g.fill();
    g.strokeStyle = "rgba(231,220,200,0.08)";
    g.lineWidth = 1;
    for (const f of [0.33, 0.66]) {
      g.beginPath();
      g.arc(c, c, (c - 7) * f, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = "rgba(231,220,200,0.78)";
    g.font = "bold 9px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("N", c - Math.sin(camYaw) * (c - 8), c - Math.cos(camYaw) * (c - 8));
    for (const [x, y, t] of radar.pts) {
      const px = c + x * k;
      const py = c - y * k;
      g.fillStyle = RADAR_COLOR[t] ?? "#fff";
      g.beginPath();
      if (t === "o") {
        g.moveTo(px, py - 5);
        g.lineTo(px + 4, py);
        g.lineTo(px, py + 5);
        g.lineTo(px - 4, py);
        g.closePath();
      } else if (t === "s" || t === "p") g.rect(px - 2.5, py - 2.5, 5, 5);
      else g.arc(px, py, t === "b" ? 4.5 : t === "e" ? 3.4 : t === "a" ? 1.8 : 2.5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#f4ead8";
    g.beginPath();
    g.moveTo(c, c - 6);
    g.lineTo(c + 4.5, c + 4.5);
    g.lineTo(c, c + 2);
    g.lineTo(c - 4.5, c + 4.5);
    g.closePath();
    g.fill();
  }, [radar, camYaw]);
  if (!radar) return null;
  return (
    <button type="button" className={`vm-minimap-button${busy ? " is-prompt" : ""}`} aria-label="Minimap. Open the map" onClick={onOpen}>
      <canvas ref={ref} className="vm-minimap" aria-hidden="true" />
    </button>
  );
}
