type Vec3 = { x: number; y: number; z: number };

/** Where a sight line first meets the ground, within `far` metres; null when it only meets sky. */
export function groundAlongRay(from: Vec3, dir: Vec3, far: number, ground: (x: number, z: number) => number): Vec3 | null {
  const at = (t: number) => ({ x: from.x + dir.x * t, y: from.y + dir.y * t, z: from.z + dir.z * t });
  const above = (t: number) => { const p = at(t); return p.y - ground(p.x, p.z); };
  let lo = 0;
  for (let hi = 0.35; lo < far; hi += 0.35 + hi * 0.03) {
    const end = Math.min(hi, far);
    if (above(end) > 0) { lo = end; continue; }
    let under = end;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + under) / 2;
      if (above(mid) > 0) lo = mid; else under = mid;
    }
    return at(under);
  }
  return null;
}
