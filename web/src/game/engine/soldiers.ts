/**
 * GX-D04 (licence-free, procedural): the soldier families on the realistic human base.
 * A footman, an archer and a black-plate knight, each a `HumanLook` that layers one of the
 * existing armour styles and the issue kit from `rig.ts` (`soldierParts`). Nothing here loads a
 * file: no models, no mocap, no new licence. Wiring these into the Keep and Citadel foes is a
 * separate change in `play/mobs.ts`, which another session owns.
 */
import { buildRealisticHuman, type HumanLook, type Rig, type SoldierKind } from "./rig.ts";

export const SOLDIER_KINDS: SoldierKind[] = ["footman", "archer", "knight"];

export const SOLDIER_LOOKS: Record<SoldierKind, HumanLook> = {
  /** Keep infantry: iron helm and mail, blue-and-gold tabard, round shield, scabbard */
  footman: {
    skin: 0xc9a07c, hair: 0x4a3626, hairStyle: "short", shirt: 0x6a6d72, coat: 0x2f4a7a, trousers: 0x3a3a3e, boots: 0x2a2018,
    belt: 0x4a3524, height: 1.82, frame: 1.08, soldier: "footman",
    armour: { head: "iron", chest: "iron", hands: "leather", legs: "iron", feet: "leather" },
  },
  /** Keep archer: leather jerkin, cowl, quiver, bracer. Lighter frame, no helm */
  archer: {
    skin: 0xc4997a, hair: 0x5a4430, hairStyle: "tied", shirt: 0x5a6a4a, coat: 0x4a5a3a, trousers: 0x4a4034, boots: 0x3a2a1c,
    belt: 0x5a3e26, height: 1.76, frame: 0.96, soldier: "archer",
    armour: { chest: "leather", hands: "leather", feet: "leather" },
  },
  /** Citadel knight: black plate, long surcoat, pauldrons, crested great helm. Taller and broader */
  knight: {
    skin: 0xbf9374, hair: 0x2a2018, hairStyle: "bald", shirt: 0x18181c, coat: 0x1c1c22, trousers: 0x18181c, boots: 0x18181c,
    belt: 0x2e2e36, height: 1.94, frame: 1.2, soldier: "knight",
    armour: { head: "bk", chest: "bk", hands: "bk", legs: "bk", feet: "bk" },
  },
};

export function buildSoldier(kind: SoldierKind, over: Partial<HumanLook> = {}): Rig {
  return buildRealisticHuman({ ...SOLDIER_LOOKS[kind], ...over });
}
