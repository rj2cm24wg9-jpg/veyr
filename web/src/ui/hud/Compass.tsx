import { memo, useMemo } from "react";

const MARKS = [["N", 0], ["E", Math.PI / 2], ["S", Math.PI], ["W", -Math.PI / 2]] as const;
const SPAN = Math.PI * 0.9;

/** A slim heading strip with the objective's bearing. Only drawn where there is room (see hud.css). */
export const Compass = memo(function Compass({ camYaw, bearing, dist }: { camYaw: number; bearing: number | null; dist: number }) {
  const marks = useMemo(
    () => MARKS.map(([l, a]) => [l, Math.atan2(Math.sin(a - camYaw), Math.cos(a - camYaw))] as const).filter(([, rel]) => Math.abs(rel) <= SPAN / 2),
    [camYaw],
  );
  return (
    <div className="vm-compass" aria-hidden="true">
      {marks.map(([l, rel]) => (
        <span key={l} className="vm-cmark" style={{ left: `${50 + (rel / SPAN) * 100}%` }}>{l}</span>
      ))}
      {bearing !== null && (
        <span className={`vm-cobj${Math.abs(bearing) > SPAN / 2 ? " edge" : ""}`} style={{ left: `${50 + (Math.max(-SPAN / 2, Math.min(SPAN / 2, bearing)) / SPAN) * 100}%` }}>
          ◆{dist > 3 && <small>{Math.round(dist)}m</small>}
        </span>
      )}
    </div>
  );
});
