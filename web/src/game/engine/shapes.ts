import * as THREE from "three";

/** Primitive builders for the procedural characters (rig.ts, hero-parts.ts): every shape is made in bone space. */

export const ell = (rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, seg = 10) => {
  const g = new THREE.SphereGeometry(1, seg, Math.max(6, Math.floor(seg * 0.75)));
  g.scale(rx, ry, rz);
  g.translate(x, y, z);
  return g;
};
export const cap = (r: number, len: number, x = 0, y = 0, z = 0, seg = 8) => {
  const g = new THREE.CapsuleGeometry(r, len, 3, seg);
  g.translate(x, y, z);
  return g;
};
export const cyl = (r0: number, r1: number, h: number, x = 0, y = 0, z = 0, seg = 10, open = false) => {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, open);
  g.translate(x, y, z);
  return g;
};
export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
};
export const cone = (r: number, h: number, x = 0, y = 0, z = 0, seg = 8) => {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  return g;
};
export const rot = (g: THREE.BufferGeometry, rx: number, ry: number, rz: number) => {
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  return g;
};
export const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);

export function closedLathe(profile: readonly (readonly [number, number])[], segments = 12, zScale = 1) {
  let area = 0;
  for (let i = 0; i < profile.length; i++) {
    const a = profile[i], b = profile[(i + 1) % profile.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
  if (area < 0) points.reverse();
  const geo = new THREE.LatheGeometry(points, segments);
  // where the profile touches the axis, a lathe emits one zero-area triangle per segment: they draw nothing
  // and only cost triangles, so they are dropped (the shape stays closed: its edges still meet in pairs)
  const pos = geo.getAttribute("position"), index = geo.getIndex()!;
  const same = (i: number, j: number) => Math.abs(pos.getX(i) - pos.getX(j)) + Math.abs(pos.getY(i) - pos.getY(j)) + Math.abs(pos.getZ(i) - pos.getZ(j)) < 1e-7;
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [u, v, w] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!same(u, v) && !same(v, w) && !same(w, u)) kept.push(u, v, w);
  }
  geo.setIndex(kept);
  geo.scale(1, 1, zScale);
  geo.computeVertexNormals();
  return geo;
}

export function curvedPlate(outline: readonly (readonly [number, number])[], thickness: number, z: number, bow = 0.006) {
  const points = [...outline];
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  if (area < 0) points.reverse();
  const n = points.length;
  const cx = points.reduce((sum, p) => sum + p[0], 0) / n;
  const cy = points.reduce((sum, p) => sum + p[1], 0) / n;
  const halfWidth = Math.max(...points.map((p) => Math.abs(p[0] - cx)), 1e-5);
  const vertices: number[] = [];
  for (const [x, y] of points) vertices.push(x, y, z + bow * (1 - ((x - cx) / halfWidth) ** 2));
  vertices.push(cx, cy, z + bow);
  const back = vertices.length / 3;
  for (const [x, y] of points) vertices.push(x, y, z + bow * (1 - ((x - cx) / halfWidth) ** 2) - thickness);
  vertices.push(cx, cy, z + bow - thickness);
  const indices: number[] = [];
  const backCenter = back + n;
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    indices.push(n, i, next, backCenter, back + next, back + i);
    indices.push(i, back + i, back + next, i, back + next, next);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export type ShellRing = { y: number; rx: number; rz: number };

export function arcShell(profile: readonly ShellRing[], start: number, length: number, segments: number, thickness: number, zCenter = 0) {
  const columns = segments + 1;
  const surfaceSize = profile.length * columns;
  const vertices: number[] = [];
  const point = (ring: ShellRing, j: number, inner: boolean) => {
    const theta = start + length * j / segments;
    const rx = inner ? Math.max(0, ring.rx - thickness) : ring.rx;
    const rz = inner ? Math.max(0, ring.rz - thickness) : ring.rz;
    return [rx * Math.sin(theta), ring.y, zCenter + rz * Math.cos(theta)];
  };
  for (const inner of [false, true]) for (const ring of profile) {
    for (let j = 0; j < columns; j++) vertices.push(...point(ring, j, inner));
  }
  const indices: number[] = [];
  const outer = (i: number, j: number) => i * columns + j;
  const inner = (i: number, j: number) => surfaceSize + i * columns + j;
  const quad = (a: number, b: number, c: number, d: number) => indices.push(a, b, c, a, c, d);
  for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < segments; j++) {
    quad(outer(i, j), outer(i, j + 1), outer(i + 1, j + 1), outer(i + 1, j));
    quad(inner(i, j + 1), inner(i, j), inner(i + 1, j), inner(i + 1, j + 1));
  }
  const last = profile.length - 1;
  for (let j = 0; j < segments; j++) {
    quad(outer(0, j + 1), outer(0, j), inner(0, j), inner(0, j + 1));
    quad(outer(last, j), outer(last, j + 1), inner(last, j + 1), inner(last, j));
  }
  for (let i = 0; i < last; i++) {
    quad(outer(i, 0), outer(i + 1, 0), inner(i + 1, 0), inner(i, 0));
    quad(outer(i, segments), outer(i + 1, segments), inner(i + 1, segments), inner(i, segments));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
