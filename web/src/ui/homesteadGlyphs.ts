import {
  Anvil, Armchair, Bed, Box, BrickWall, Cog, DoorOpen, Droplet, Factory, Flag, Flame,
  FlaskConical, Flower2, Gem, Hammer, House, Lamp, Layers, Package, Shirt, Table,
  type LucideIcon,
} from "lucide-react";

/** Picker glyph per buildable piece kind. Every pieceKinds() entry needs one —
 * homesteadGlyphs.test.ts pins that, so a new piece cannot silently fall back
 * to the generic hammer in the build picker. */
export const BUILD_GLYPHS: Record<string, LucideIcon> = {
  floor: Layers, wall: BrickWall, doorway: DoorOpen, roof: House, stairs: Layers,
  fence: BrickWall, chest: Box, campfire: Flame, bed: Bed, bench: Hammer,
  base_forge: Factory, base_anvil: Anvil, base_alchemy: FlaskConical,
  base_furnace: Flame, base_sawmill: Cog, base_jeweller: Gem, base_rack: Shirt,
  stone_floor: Layers, stone_wall: BrickWall, window: BrickWall, palisade: BrickWall,
  barrel: Package, strongbox: Box, table: Table, chair: Armchair,
  torch: Flame, lantern: Lamp, planter: Flower2, banner: Flag, well: Droplet,
};
