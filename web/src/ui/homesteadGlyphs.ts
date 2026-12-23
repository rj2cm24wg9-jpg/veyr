import {
  Anvil, AppWindow, Armchair, Bed, Box, BrickWall, Castle, Cog, DoorClosed, DoorOpen, Droplet, Factory,
  Fence, Flag, Flame, FlameKindling, FlaskConical, Flower2, Gem, Grid2x2, Heater, House, Lamp, LampWallUp, Layers,
  Layers2, Logs, Package, Shirt, Swords, Table, Target, Vault, Wrench,
  type LucideIcon,
} from "lucide-react";

/** Picker glyph per buildable piece kind. Every pieceKinds() entry needs one, and
 * no two pieces share one — homesteadGlyphs.test.ts pins both, so a new piece
 * cannot silently fall back to the generic hammer or look like another piece. */
export const BUILD_GLYPHS: Record<string, LucideIcon> = {
  floor: Layers, wall: BrickWall, doorway: DoorOpen, roof: House, stairs: Layers2,
  fence: Fence, chest: Box, campfire: Flame, bed: Bed, bench: Wrench,
  base_forge: Factory, base_anvil: Anvil, base_alchemy: FlaskConical,
  base_furnace: Heater, base_sawmill: Cog, base_jeweller: Gem, base_rack: Shirt,
  stone_floor: Grid2x2, stone_wall: Castle, window: AppWindow, palisade: Logs,
  barrel: Package, strongbox: Vault, table: Table, chair: Armchair,
  torch: LampWallUp, lantern: Lamp, planter: Flower2, banner: Flag, well: Droplet, quintain: Swords, watchfire: FlameKindling, gate: DoorClosed, archery_target: Target,
};
