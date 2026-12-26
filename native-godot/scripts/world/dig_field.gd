class_name DigField
extends RefCounted
## The rock itself, with no nodes in it: a grid of points half a metre apart, each a density byte (128 is the surface)
## and a material byte. Digging lowers densities. The start shape comes from a seed alone, so a save keeps only the
## points that were changed.

enum { SOIL, STONE, COPPER, COAL, IRON, BEDROCK }

const CELL := 0.5
const SURFACE := 128
const ORE := {STONE: "stone", COPPER: "copper", COAL: "coal", IRON: "iron"}
## points of a material to break for one item
const PER_ITEM := 6
## Raise this if generate() ever changes shape: a save made with another shape is not laid over it.
const SHAPE := 1

var size: Vector3i
var ground: int ## the y index of the village's ground level
var field_seed: int
var _whole := PackedByteArray() ## `density` before anybody dug
var density := PackedByteArray()
var material := PackedByteArray()
var tops := PackedFloat32Array() ## the hill's first height at each x, z: how deep a place lies is measured from it
var edits: Dictionary = {} ## point index -> density
var spare: Dictionary = {} ## material -> points broken toward the next item
var skinned := false ## some of its surface is to be drawn apart, as `skin` says


func _init(p_size := Vector3i(64, 40, 64), p_ground := 18, p_seed := 1234) -> void:
	size = p_size
	ground = p_ground
	field_seed = p_seed
	generate()
	_whole = density.duplicate()


## The rock as nobody has dug it.
func renew() -> void:
	density = _whole.duplicate()
	edits.clear()
	spare.clear()


## The rock as it is now, for a worker thread to read while digging goes on.
func still() -> DigField:
	var f := DigField.new(Vector3i.ZERO)
	f.size = size
	f.ground = ground
	f.density = density.duplicate()
	f.material = material # neither is ever written to again after generate()
	f.tops = tops
	return f


func index(p: Vector3i) -> int:
	return p.x + size.x * (p.z + size.z * p.y)


func inside(p: Vector3i) -> bool:
	return p.x >= 0 and p.y >= 0 and p.z >= 0 and p.x < size.x and p.y < size.y and p.z < size.z


func at(p: Vector3i) -> int:
	return density[index(p)] if inside(p) else 0


## Whether a place, in the site's own metres, is within the rock.
func solid(p: Vector3) -> bool:
	return at(Vector3i((p / CELL).round())) >= SURFACE


func generate() -> void:
	var hills := FastNoiseLite.new()
	hills.seed = field_seed
	hills.frequency = 0.045
	var veins := FastNoiseLite.new()
	veins.seed = field_seed + 7
	veins.frequency = 0.085
	density.resize(size.x * size.y * size.z)
	material.resize(density.size())
	tops.resize(size.x * size.z)
	for z in size.z:
		for x in size.x:
			var u := 2.0 * x / (size.x - 1) - 1.0
			var w := 2.0 * z / (size.z - 1) - 1.0
			var rim := x < 2 or z < 2 or x >= size.x - 2 or z >= size.z - 2
			var lift := smoothstep(1.0, 0.25, sqrt(u * u + w * w))
			# the rim sits just under the village ground, so the two never fight for the same surface
			var top := ground - 0.3 + lift * (14.0 + 5.0 * hills.get_noise_2d(x, z))
			tops[x + size.x * z] = top
			for y in size.y:
				var i := index(Vector3i(x, y, z))
				var d := top - y
				density[i] = clampi(roundi(SURFACE + d * 100.0), 0, 255)
				var m := STONE
				if y < 2 or rim:
					m = BEDROCK
				elif d < 2.2:
					m = SOIL
				else:
					var v := veins.get_noise_3d(x, y * 1.4, z)
					if v > 0.3:
						m = COPPER
					elif v < -0.42 and y < ground:
						m = IRON
					elif v < -0.34:
						m = COAL
				material[i] = m


## How much one swing takes out of a material: nothing if the pick is too poor, else its share of the ore's hits.
static func bite(mat: int, pick_tier: int) -> float:
	if mat == BEDROCK:
		return 0.0
	if mat == SOIL:
		return 1.0
	var ore: Dictionary = GameData.ores[ORE[mat]]
	if pick_tier < int(ore.tier):
		return 0.0
	return minf(2.0, 1.0 + pick_tier - int(ore.tier)) / float(ore.hits)


## The material of the nearest solid point to a place on the surface.
func material_near(local: Vector3) -> int:
	var c := Vector3i((local / CELL).round())
	var best := INF
	var found := BEDROCK
	for y in range(c.y - 1, c.y + 2):
		for z in range(c.z - 1, c.z + 2):
			for x in range(c.x - 1, c.x + 2):
				var p := Vector3i(x, y, z)
				var far := (Vector3(p) * CELL).distance_squared_to(local)
				if far < best and at(p) >= SURFACE:
					best = far
					found = material[index(p)]
	return found


## One swing. Returns {changed: bool, drops: {item id: n}, broke: [material], lo, hi: the points it changed}.
func dig(local: Vector3, radius: float, pick_tier: int) -> Dictionary:
	var lo := Vector3i(((local - Vector3.ONE * radius) / CELL).ceil()).clamp(Vector3i.ZERO, size - Vector3i.ONE)
	var hi := Vector3i(((local + Vector3.ONE * radius) / CELL).floor()).clamp(Vector3i.ZERO, size - Vector3i.ONE)
	var out := {"changed": false, "drops": {}, "broke": [], "lo": hi, "hi": lo}
	for y in range(lo.y, hi.y + 1):
		for z in range(lo.z, hi.z + 1):
			for x in range(lo.x, hi.x + 1):
				var p := Vector3i(x, y, z)
				var far := (Vector3(p) * CELL).distance_to(local)
				var i := index(p)
				var before := density[i]
				if far > radius or before == 0:
					continue
				var mat := material[i]
				var share := bite(mat, pick_tier)
				if share <= 0.0:
					continue
				# full strength through most of the ball, easing off at its edge
				var after := maxi(0, before - ceili(share * 255.0 * smoothstep(1.0, 0.6, far / radius)))
				if after == before:
					continue
				density[i] = after
				edits[i] = after
				out.changed = true
				out.lo = p.min(out.lo)
				out.hi = p.max(out.hi)
				if before >= SURFACE and after < SURFACE:
					if not out.broke.has(mat):
						out.broke.append(mat)
					if ORE.has(mat):
						spare[mat] = int(spare.get(mat, 0)) + 1
						if spare[mat] >= PER_ITEM:
							spare.erase(mat)
							var id: String = GameData.ores[ORE[mat]].item
							out.drops[id] = int(out.drops.get(id, 0)) + 1
	return out


## Whether the face between a solid point and an open one is drawn apart. Asked only if `skinned`.
func skin(_solid: Vector3i, _open: Vector3i) -> bool:
	return false


## The colour of a cell's vertex, from its eight corners' densities; its alpha is 1 on the hill's first skin and 0 from two
## and a half points down, which shaders/look/dug.gdshader takes for grass and weather.
func paint(p: Vector3i, c: PackedInt32Array) -> Color:
	var sum := Color(0, 0, 0)
	var n := 0
	for k in 8:
		if c[k] >= SURFACE:
			sum += DigMesher.COLORS[material[index(p + DigMesher.CORNERS[k])]]
			n += 1
	sum = sum / n
	# a little unevenness in the brush, the same every time the chunk is drawn
	var tone := 0.88 + 0.24 * float(absi(hash(p)) % 1000) / 1000.0
	# the sky's light does not follow a tunnel in: rock under the first surface goes toward soot
	var deep := tops[clampi(p.x, 0, size.x - 1) + size.x * clampi(p.z, 0, size.z - 1)] - p.y
	tone *= lerpf(1.0, 0.34, smoothstep(2.0, 9.0, deep))
	return Color(sum.r * tone, sum.g * tone, sum.b * tone, 1.0 - smoothstep(1.2, 2.5, deep))


func to_data() -> Dictionary:
	var at_ := PackedInt32Array(edits.keys())
	var is_ := PackedByteArray(edits.values())
	# the engine calls packing nothing an error, and a hill nobody has dug has nothing to pack
	return {
		"shape": SHAPE, "seed": field_seed, "size": [size.x, size.y, size.z], "n": at_.size(),
		"at": Marshalls.raw_to_base64(at_.to_byte_array()) if at_ else "", "is": Marshalls.raw_to_base64(is_) if is_ else "",
		"spare": ORE.keys().map(func(m: int) -> int: return spare.get(m, 0)),
	}


## Lays saved digging over a fresh field. False, and nothing dug, if it belongs to another shape or is damaged.
func from_data(d: Dictionary) -> bool:
	renew()
	var s: Array = d.get("size", [])
	if int(d.get("shape", 0)) != SHAPE or int(d.get("seed", 0)) != field_seed or s.size() != 3 or Vector3i(s[0], s[1], s[2]) != size:
		return false
	var at_ := Marshalls.base64_to_raw(d.get("at", "")).to_int32_array()
	var is_ := Marshalls.base64_to_raw(d.get("is", ""))
	if at_.size() != is_.size() or at_.size() != int(d.get("n", -1)):
		return false
	for i in at_:
		if i < 0 or i >= density.size():
			return false
	for k in at_.size():
		density[at_[k]] = is_[k]
		edits[at_[k]] = is_[k]
	var left: Array = d.get("spare", [])
	for k in mini(left.size(), ORE.size()):
		if int(left[k]) > 0:
			spare[ORE.keys()[k]] = int(left[k])
	return true
