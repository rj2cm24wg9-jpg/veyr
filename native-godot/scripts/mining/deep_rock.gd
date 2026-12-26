class_name DeepRock
## What the deep is made of: its rock and ores, its five layers, and how any 8 m chunk of it is grown from a seed. No
## nodes and no state, so it runs on any thread, and the same seed grows the same rock in any order.

## The first six are DigField's own numbers, so the copper hill and the deep speak of the same rock.
enum {
	SOIL, STONE, COPPER, COAL, IRON, BEDROCK, TIN, AMETHYST, DUSKQUARTZ, SILVER, GOLD, BLACKIRON, BLIGHTSILVER, RIMEGLASS,
	SAPPHIRE, GRAVEIRON, RUBY, EMBERITE, VEYRHEART,
	RUBBLE, ## stone somebody laid
}
## The open air above the ground, in a grown chunk. Not materials: they are never in a save, and what is dug there is soil.
const SKY := 255
const HELD_SKY := 254 ## over ground that may not be dug

## material -> its row in data/ores.json. A material's number is in saves: add at the end, never renumber.
const ORE := {
	STONE: "stone", COPPER: "copper", COAL: "coal", IRON: "iron", TIN: "tin", AMETHYST: "amethyst", DUSKQUARTZ: "duskquartz",
	SILVER: "silver", GOLD: "gold", BLACKIRON: "blackiron", BLIGHTSILVER: "blightsilver", RIMEGLASS: "rimeglass",
	SAPPHIRE: "sapphire", GRAVEIRON: "graveiron", RUBY: "ruby", EMBERITE: "emberite", VEYRHEART: "veyrheart", RUBBLE: "stone",
}
const COUNT := RUBBLE + 1

const CELL := DigField.CELL
const SURFACE := DigField.SURFACE
const SPAN := 16 ## points along a chunk's side
const POINTS := SPAN * SPAN * SPAN
const LAYER_POINTS := 48 ## 24 m of rock to a layer
const DEPTH := LAYER_POINTS * 5
const REACH := 512 ## points from the shaft to the world's side, 256 m
## Raise this if grow() ever changes: a save made in another shape is not laid over it.
const SHAPE := 1
## Where the shaft comes down: the middle of the first chamber, in points.
const LANDING := Vector3i(0, -10, 0)
const CHAMBER := Vector3(11, 7, 11)

## Top to bottom. `ores` is [material, weight]; `rich` is how high the vein noise must stand to be ore, `open` how wide the
## caves run, `tint` the host rock (Painted Dusk). Which pick each ore needs is ores.json's business, not this table's.
const LAYERS: Array[Dictionary] = [
	{"name": "The Root Cellars", "rich": 0.34, "open": 0.020, "tint": Color("8d8177"), "ores": [[COPPER, 5], [TIN, 4]]},
	{"name": "The Soot Cuts", "rich": 0.33, "open": 0.024, "tint": Color("6f6470"), "ores": [[COAL, 6], [COPPER, 2], [DUSKQUARTZ, 2], [AMETHYST, 1]]},
	{"name": "The Iron Galleries", "rich": 0.34, "open": 0.030, "tint": Color("7d6359"), "ores": [[IRON, 6], [COAL, 2], [SILVER, 2], [GOLD, 1]]},
	{"name": "The Drowned Dark", "rich": 0.36, "open": 0.036, "tint": Color("56607a"), "ores": [[BLACKIRON, 5], [BLIGHTSILVER, 2], [RIMEGLASS, 2], [SAPPHIRE, 1]]},
	{"name": "The Ember Deep", "rich": 0.38, "open": 0.030, "tint": Color("5c3f45"), "ores": [[GRAVEIRON, 5], [RUBY, 2], [EMBERITE, 2], [VEYRHEART, 1]]},
]

const COLORS := {
	TIN: Color("b9b3a4"), AMETHYST: Color("8a5cc0"), DUSKQUARTZ: Color("f0a878"), SILVER: Color("cfd2de"), GOLD: Color("e0ac48"),
	BLACKIRON: Color("37364e"), BLIGHTSILVER: Color("8fb878"), RIMEGLASS: Color("8fd8ee"), SAPPHIRE: Color("3f6ed0"),
	GRAVEIRON: Color("b08c60"), RUBY: Color("c83c4a"), EMBERITE: Color("ff8a3c"), VEYRHEART: Color("ff5a50"), RUBBLE: Color("a2968a"),
}

## The ores that ores.json says shine.
const GLOWS: Array[int] = [DUSKQUARTZ, RIMEGLASS, EMBERITE, VEYRHEART]


## 0 to 4 for a point's y, or the nearest layer above and below the deep.
static func layer_of(y: int) -> int:
	return clampi((-1 - y) / LAYER_POINTS, 0, LAYERS.size() - 1) if y < 0 else 0


static func chunk_of(p: Vector3i) -> Vector3i:
	return Vector3i(p.x >> 4, p.y >> 4, p.z >> 4)


static func index_of(p: Vector3i) -> int:
	return (p.x & 15) + SPAN * ((p.z & 15) + SPAN * (p.y & 15))


static func in_world(c: Vector3i) -> bool:
	var r := REACH / SPAN
	return c.y < 0 and c.y >= -DEPTH / SPAN and c.x >= -r and c.x < r and c.z >= -r and c.z < r


## Rock nothing breaks: the roof, the floor and the four sides.
static func is_footing(p: Vector3i) -> bool:
	return p.y >= -2 or p.y < 3 - DEPTH or p.x < 3 - REACH or p.z < 3 - REACH or p.x >= REACH - 3 or p.z >= REACH - 3


## How much of a material one swing takes: DigField's rule, for every ore.
static func bite(mat: int, pick_tier: int) -> float:
	if mat == BEDROCK or mat == HELD_SKY:
		return 0.0
	if mat == SOIL or mat == SKY:
		return 1.0
	var ore: Dictionary = GameData.ores[ORE[mat]]
	if pick_tier < int(ore.tier):
		return 0.0
	return minf(2.0, 1.0 + pick_tier - int(ore.tier)) / float(ore.hits)


## The noises for one seed. Build once and share: reading them changes nothing.
static func noises(world_seed: int) -> Array[FastNoiseLite]:
	var out: Array[FastNoiseLite] = []
	# two winding sheets, whose crossing is a tunnel, and the veins
	for f: float in [0.021, 0.024, 0.085]:
		var n := FastNoiseLite.new()
		n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
		n.fractal_type = FastNoiseLite.FRACTAL_NONE if f < 0.05 else FastNoiseLite.FRACTAL_FBM
		n.fractal_octaves = 2
		n.seed = (world_seed + 101 * out.size()) & 0x7fffffff
		n.frequency = f
		out.append(n)
	return out


## {density, material, solid: no point of it is open}
static func grow(world_seed: int, noise: Array[FastNoiseLite], c: Vector3i) -> Dictionary:
	var density := PackedByteArray()
	var material := PackedByteArray()
	density.resize(POINTS)
	material.resize(POINTS)
	density.fill(255)
	if not in_world(c):
		material.fill(BEDROCK)
		return {"density": density, "material": material, "solid": true}
	var solid := true
	var winding := noise[0]
	var crossing := noise[1]
	var veins := noise[2]
	var from := c * SPAN
	# only a chunk at the world's edge has footing in it to look for
	var edge := is_footing(from) or is_footing(from + Vector3i.ONE * (SPAN - 1))
	var near := absi(c.x * 2 + 1) <= 3 and absi(c.z * 2 + 1) <= 3 and c.y >= -2
	var i := 0
	for y in range(from.y, from.y + SPAN):
		for z in range(from.z, from.z + SPAN):
			for x in range(from.x, from.x + SPAN):
				if edge and is_footing(Vector3i(x, y, z)):
					material[i] = BEDROCK
					i += 1
					continue
				var a := winding.get_noise_3d(x, y * 1.6, z)
				# the layers do not meet on a ruled line
				var layer := layer_of(mini(-1, y + int(a * 9.0)))
				var l := LAYERS[layer]
				var b := crossing.get_noise_3d(x, y * 1.6, z)
				var rock: float = (a * a + b * b - l.open) * 2600.0
				if near:
					var r := (Vector3(x, y, z) - Vector3(LANDING)) / CHAMBER
					rock = minf(rock, (r.length() - 1.0) * 420.0)
				var d := clampi(roundi(SURFACE + rock), 0, 255)
				density[i] = d
				if d < SURFACE:
					solid = false
				var m := STONE
				if veins.get_noise_3d(x, y * 1.3, z) > l.rich:
					m = pick_ore(world_seed, l.ores, x, y, z)
				elif layer == 0 and y > -14 and d < 250:
					m = SOIL
				material[i] = m
				i += 1
	return {"density": density, "material": material, "solid": solid}


## One kind of ore to each 6 m block of rock, so a vein is mostly one thing.
static func pick_ore(world_seed: int, ores: Array, x: int, y: int, z: int) -> int:
	var total := 0
	for o: Array in ores:
		total += int(o[1])
	var at := dice(world_seed, floori(x / 12.0), floori(y / 12.0), floori(z / 12.0)) % total
	for o: Array in ores:
		at -= int(o[1])
		if at < 0:
			return o[0]
	return STONE


## Our own hash and not the engine's, which another version of the engine may change.
static func dice(s: int, x: int, y: int, z: int) -> int:
	var h := s & 0x7fffffff
	for v: int in [x, y, z]:
		h = ((h ^ (v & 0xffffffff)) * 0x5bd1e995) & 0xffffffff
		h ^= h >> 15
	return ((h * 0x27d4eb2f) & 0xffffffff) >> 8
