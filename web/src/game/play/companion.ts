import * as THREE from "three";
import { createAnimal, type Animal } from "./procedural-animals";
import {
  canFollow, feedCompanion, readCompanion, trustState,
  DOG_TRUST_THRESHOLD, type CompanionMode, type CompanionSave, type TrustState,
} from "../data/companion";

export { DOG_TRUST_THRESHOLD, readCompanion, trustState };
export type { CompanionMode, CompanionSave, TrustState };

export class DogCompanion {
  readonly animal: Animal;
  readonly save: CompanionSave;
  private target = new THREE.Vector3();
  private velocity = new THREE.Vector3();
  private actionT = 0;

  constructor(saved: Partial<CompanionSave> = {}) {
    this.save = { species: "dog", seed: saved.seed ?? 17, trust: Math.max(0, saved.trust ?? 0), mode: saved.mode === "follow" ? "follow" : "stay" };
    this.animal = createAnimal("dog", { seed: this.save.seed, quality: "medium" });
    this.animal.object.visible = this.save.trust >= DOG_TRUST_THRESHOLD;
  }

  get state(): TrustState { return trustState(this.save.trust); }
  get canFollow(): boolean { return canFollow(this.save); }
  feed(): TrustState { Object.assign(this.save, feedCompanion(this.save)); this.animal.object.visible = this.canFollow; return this.state; }
  command(mode: CompanionMode): CompanionMode {
    if (mode === "follow" && !this.canFollow) return this.save.mode;
    this.save.mode = mode;
    return mode;
  }
  action(name: "greet" | "playbow" | "sniff" | "dig"): Promise<"done"> { this.actionT = 0.8; return this.animal.play(name); }
  update(dt: number, player: { x: number; y: number; z: number; vx?: number; vz?: number }) {
    if (!this.animal.object.visible) return; // not won over yet: nobody sees it, and posing it cost as much as a villager
    this.target.set(player.x - Math.sin(0.7) * 2.5, player.y, player.z - Math.cos(0.7) * 2.5);
    this.velocity.set(player.vx ?? 0, 0, player.vz ?? 0);
    if (this.canFollow && this.save.mode === "follow") this.animal.follow(this.target, this.velocity);
    else this.animal.stop();
    this.actionT = Math.max(0, this.actionT - dt);
    this.animal.update(dt);
  }
  snapshot(): CompanionSave { return { ...this.save }; }
  dispose(): void { this.animal.dispose(); }
}
