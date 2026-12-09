import type * as THREE from "three";
import { tagOf } from "./tag.ts";

export type Disposable = THREE.BufferGeometry | THREE.Material | THREE.Texture;
export type DisposeResource = { dispose: () => void };
export type DisposeLater = (resource: DisposeResource) => void;

export function selectDisposable<T extends Disposable>(owned: Iterable<T>, inUse: ReadonlySet<T>): T[] {
  return [...new Set(owned)].filter((resource) => !inUse.has(resource) && tagOf(resource).owner !== "shared");
}
