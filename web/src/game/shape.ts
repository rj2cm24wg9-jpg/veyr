import * as THREE from "three";

export type Rgb = readonly [number, number, number];

/** Coloured triangles gathered by hand, so every part shares one small vertex layout. */
export class Shape {
  private pos: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private bend: number[] = [];
  /** `flex`: how the wind takes this corner (engine/kit.ts windyBatch) */
  v(x: number, y: number, z: number, c: Rgb, flex = 0) { this.pos.push(x, y, z); this.col.push(...c); this.bend.push(flex); return this.pos.length / 3 - 1; }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aFlex", new THREE.Float32BufferAttribute(this.bend, 1));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}
