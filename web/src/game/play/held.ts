import * as THREE from "three";
import { loadModel } from "../engine/models";
import { resolveWeapons01Held, weapons01Url } from "../engine/weapons01";
import { meshy18Url, resolveMeshy18Held } from "../engine/meshy18";
import type { ItemDef } from "../data/items";
import type { Rig } from "../engine/rig";

// What the hands hold, the same for the local player (Game.ts) and for everyone else (remote.ts): a code-built stand-in
// first, then the modelled item once it has loaded.

/** BOW-STAFF-01: a bow is held in the left hand (the right draws the string); everything else in the right. */
export const heldSide = (w: ItemDef): "L" | "R" => (resolveWeapons01Held(w)?.hand === "L" ? "L" : "R");

const lit = (root: THREE.Object3D) => root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });

/** Swaps a weapon's stand-in for its model, if it has one, once that has loaded and the stand-in is still what is held. */
export function dressWeapon(placeholder: THREE.Object3D, w: ItemDef, isCurrent: () => boolean, onSwap: (model: THREE.Object3D) => void) {
  const held01 = resolveWeapons01Held(w);
  if (!held01) return;
  void loadModel(weapons01Url(held01.file)).then((tpl) => {
    if (!isCurrent()) return;
    const parent = placeholder.parent;
    if (!parent) return;
    const model = new THREE.Group();
    const body = tpl.scene.clone(true);
    body.rotation.set(...held01.fit.rot);
    body.scale.setScalar(held01.fit.scale);
    body.position.set(...held01.fit.at);
    lit(body);
    model.add(body);
    model.name = placeholder.name.startsWith("stowed:") ? "stowed:" + held01.key : "held:" + held01.key;
    parent.remove(placeholder);
    onSwap(model);
    parent.add(model);
  }, () => {});
}

const SHIELD_SIZE = 0.7;

/** MESHY-18: any equipped shield-moveset item gets the round wooden shield visual. */
export function loadShield(shield: { id: string; family: string; moveset: string }): Promise<THREE.Object3D | null> {
  const shield18 = resolveMeshy18Held(shield);
  if (!shield18) return Promise.resolve(null);
  return loadModel(meshy18Url(`${shield18.key}.glb`)).then((tpl) => {
    // the model is 0.8 m across with its origin at the bottom rim, so hung as it is it stands up over the face: it is drawn at
    // 0.56 m inside a holder at its centre, and the holder sits on the forearm where the stand-in did
    const face = tpl.scene.clone(true);
    face.scale.setScalar(SHIELD_SIZE);
    face.position.y = -0.4 * SHIELD_SIZE;
    const model = new THREE.Group().add(face);
    model.rotation.set(0, Math.PI / 2, 0);
    model.position.set(0.06, 0.05, -0.1);
    lit(model);
    return model;
  }, () => null);
}

/** Where the weapon put away lies across the back, on the standing body (Game.ts STOW, for the local player). */
export const STOW = { at: [-0.18, 1.62, -0.22], rot: [0, 0, -2.6] } as const;

/** How much further out it lies over a hard cuirass, which stands off the body: any closer and the blade runs through the plate. */
export const PLATE_CLEAR = 0.1;

/** The place on a body's back for the weapon put away: on the chest itself, as the local player's is, once the hero skin is on. */
export function backSocket(rig: Rig, plated = false): THREE.Object3D {
  const had = rig.group.getObjectByName("stow:back");
  if (had) return had;
  const socket = new THREE.Group();
  socket.name = "stow:back";
  socket.position.set(...STOW.at);
  socket.rotation.set(...STOW.rot);
  // the body may be in the middle of a stride: measured from the chest at rest, where every bone is unturned
  for (const b of ["root", "hips", "spine", "chest"]) if (rig.rest[b]) socket.position.sub(rig.rest[b]);
  if (plated) socket.position.z -= PLATE_CLEAR;
  rig.bones.chest.add(socket);
  return socket;
}
