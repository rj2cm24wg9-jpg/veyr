import * as THREE from "three";
import type { Animal as LibraryAnimal } from "../vendor/procedural-animals/src/index.js";
import type * as ProceduralAnimals from "../vendor/procedural-animals/src/index.js";

export type AnimalSpecies = "dog" | "wolf" | "deer" | "horse";
export type AnimalQuality = "medium" | "low";

export type Animal = {
  object: THREE.Object3D;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  gears: { walk: number; trot: number };
  follow(target: THREE.Vector3, velocity?: THREE.Vector3): void;
  stop(): void;
  update(dt: number): void;
  play(action: string): Promise<"done">;
  dispose(): void;
};

const ACTIONS: Record<string, string> = { greet: "stand", playbow: "sit", sniff: "eat", dig: "eat" };
let libraryPromise: Promise<typeof ProceduralAnimals> | undefined;
const loadLibrary = () => libraryPromise ??= import("../vendor/procedural-animals/src/index.js");

function libraryQuality(species: AnimalSpecies, quality: AnimalQuality): "medium" | "crowd" {
  return species === "dog" && quality === "medium" ? "medium" : "crowd";
}

export function createAnimal(species: AnimalSpecies, options: { seed: number; quality?: AnimalQuality; position?: THREE.Vector3 }): Animal {
  const position = (options.position ?? new THREE.Vector3()).clone();
  const velocity = new THREE.Vector3();
  const target = position.clone();
  const object = new THREE.Group();
  object.name = `procedural_animal_${species}_${options.seed}`;
  let animal: LibraryAnimal | null = null;
  let disposed = false;
  let pendingAction: string | null = null;
  const syncFollow = () => { if (animal) animal.follow(target, velocity); };
  void loadLibrary().then(({ createAnimal: buildProceduralAnimal }) => buildProceduralAnimal(species, {
    seed: options.seed,
    quality: libraryQuality(species, options.quality ?? "medium"),
    position,
    worker: true,
    castShadow: true,
    receiveShadow: true,
  })).then((built) => {
    if (disposed) { built.dispose(); return; }
    animal = built;
    object.add(built.object);
    syncFollow();
    if (pendingAction) { void built.play(ACTIONS[pendingAction] ?? pendingAction); pendingAction = null; }
  }).catch(() => {
    // A failed worker/build leaves the stable facade harmlessly empty.
  });
  return {
    object,
    position,
    velocity,
    get gears() { return { walk: animal?.gears.walk ?? 1.5, trot: animal?.gears.trot ?? 3.2 }; },
    follow(next, nextVelocity = new THREE.Vector3()) {
      target.copy(next);
      velocity.copy(nextVelocity);
      syncFollow();
    },
    stop() { velocity.set(0, 0, 0); animal?.stop(); },
    update(dt) {
      if (!animal || disposed) return;
      animal.update(dt);
      position.copy(animal.position);
      velocity.copy(animal.velocity);
    },
    async play(name) {
      pendingAction = name;
      if (animal) { pendingAction = null; await animal.play(ACTIONS[name] ?? name); }
      return "done";
    },
    dispose() { disposed = true; animal?.dispose(); object.parent?.remove(object); },
  };
}

export const PROCEDURAL_ANIMALS_SOURCE = "https://github.com/majidmanzarpour/threejs-procedural-animals";
export const PROCEDURAL_ANIMALS_PIN = "c95ae49";
