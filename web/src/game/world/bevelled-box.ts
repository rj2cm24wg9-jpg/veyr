import * as THREE from "three";

/** A deliberately shallow bevel: it catches the physical-sky light without making a costly hero mesh. */
const bevelCache = new Map<string, THREE.BufferGeometry>();
export function bevelledBox(w: number, h: number, d: number, bevel = 0.08) {
  const key = `${w}|${h}|${d}|${bevel}`;
  const cached = bevelCache.get(key);
  if (cached) return cached.clone();
  const s = new THREE.Shape();
  const x = w / 2, y = h / 2, b = Math.min(bevel, x * 0.35, y * 0.35);
  s.moveTo(-x + b, -y); s.lineTo(x - b, -y); s.quadraticCurveTo(x, -y, x, -y + b);
  s.lineTo(x, y - b); s.quadraticCurveTo(x, y, x - b, y); s.lineTo(-x + b, y);
  s.quadraticCurveTo(-x, y, -x, y - b); s.lineTo(-x, -y + b); s.quadraticCurveTo(-x, -y, -x + b, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: bevel * 0.45, bevelThickness: bevel * 0.35, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -d / 2);
  bevelCache.set(key, g);
  return g.clone();
}

/** The two triangles of wall under the ends of a ridged roof: w long, d across, `rise` from wall top (y 0) to ridge. */
export function gables(w: number, d: number, rise: number) {
  const x = w / 2, z = d / 2, position: number[] = [], uv: number[] = [];
  for (const side of [-1, 1]) {
    for (const [a, y] of [[side * z, 0], [-side * z, 0], [0, rise]]) {
      position.push(side * x, y, a);
      uv.push(a / 2, y / 2); // one tile of plaster to two metres, as the walls have it
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
