class_name LandRock
extends DeepSource
## The rock under a land, up to its grass: soil, stone and the five layers' ores (DeepRock), winding cracks, and the caves of
## CaveNet cut through it. Points above the ground are SKY.

const SHAPE := 2 ## raise it if anything here ever grows another rock
const REACH := 960 ## points from the middle to each side, 480 m
const ROOF := 160 ## 80 m up: higher than any hill
const SQUARE := 183 ## points: Hearthfen's own ground, a metre and a half past its edge
const LID := -27 ## under Hearthfen nothing above this point is open, and nobody digs there
const SOIL_DEEP := 7.0
const ROOTS := 3 ## how many points down a tree holds its ground

var land: CaveLand
var net: CaveNet
var holds: Array[Vector4] = [] ## places no pick may spoil: x, z, how far round, how deep, in metres
var _rough := FastNoiseLite.new()


func _init(p_seed: int, p_land: CaveLand, p_holds: Array[Vector4] = []) -> void:
	super(p_seed)
	land = p_land
	holds = p_holds
	net = CaveNet.new(world_seed, land)
	_rough.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	_rough.fractal_type = FastNoiseLite.FRACTAL_NONE
	_rough.seed = (world_seed + 977) & 0x7fffffff
	_rough.frequency = 0.17


func shape() -> int:
	return SHAPE


func in_world(c: Vector3i) -> bool:
	return c.y < ROOF / 16 and c.y >= -DeepRock.DEPTH / 16 and c.x >= -REACH / 16 and c.x < REACH / 16 and c.z >= -REACH / 16 and c.z < REACH / 16


func is_footing(p: Vector3i) -> bool:
	return p.y >= ROOF or p.y < 3 - DeepRock.DEPTH or p.x < 3 - REACH or p.z < 3 - REACH or p.x >= REACH - 3 or p.z >= REACH - 3


func is_held(p: Vector3i) -> bool:
	return is_footing(p) or held_by(Vector3(p) * DeepRock.CELL) != ""


static func in_square(x: int, z: int) -> bool:
	return absi(x) <= SQUARE and absi(z) <= SQUARE


## Why the ground here may not be dug or built on, or "".
func held_by(at: Vector3) -> String:
	if in_square(roundi(at.x / DeepRock.CELL), roundi(at.z / DeepRock.CELL)):
		return "Hearthfen stands on this ground." if at.y > LID * DeepRock.CELL else ""
	var ground := land.height(at.x, at.z)
	for h in holds:
		if Vector2(at.x, at.z).distance_to(Vector2(h.x, h.y)) < h.z and at.y > ground - h.w:
			return "This place is not yours to dig."
	if at.y > ground - ROOTS * DeepRock.CELL and _trunks(Vector2(at.x, at.z), Vector2(at.x, at.z)).any(func(t: Vector2) -> bool: return t.distance_to(Vector2(at.x, at.z)) < 1.1):
		return "Roots hold this ground."
	return ""


## The trees that stand in a box, or within their own roots of it.
func _trunks(lo: Vector2, hi: Vector2) -> Array[Vector2]:
	var out: Array[Vector2] = []
	var from := ((lo - Vector2.ONE * 1.2) / WildsShape.TREE_CELL).floor()
	var to := ((hi + Vector2.ONE * 1.2) / WildsShape.TREE_CELL).floor()
	for z in range(int(from.y), int(to.y) + 1):
		for x in range(int(from.x), int(to.x) + 1):
			for t in land.trees(Vector2i(x, z)):
				if t.x > lo.x - 1.2 and t.x < hi.x + 1.2 and t.z > lo.y - 1.2 and t.z < hi.y + 1.2:
					out.append(Vector2(t.x, t.z))
	return out


func grow(c: Vector3i) -> Dictionary:
	var density := PackedByteArray()
	var material := PackedByteArray()
	density.resize(DeepRock.POINTS)
	material.resize(DeepRock.POINTS)
	if not in_world(c):
		var above := c.y >= ROOF / 16
		density.fill(0 if above else 255)
		material.fill(DeepRock.SKY if above else DeepRock.BEDROCK)
		return {"density": density, "material": material, "solid": true, "sky": above, "bare": above}
	var from := c * 16
	# the ground, and what must hang whole beneath it, never come lower than this
	var high := from.y + 15 > -30
	var top := PackedFloat32Array()
	var level := PackedFloat32Array()
	var kept := PackedByteArray() # how deep each column of points is held by a tree or a place
	if high:
		var t := land.tops(Vector2i(c.x, c.z))
		top = t[0]
		level = t[1]
		var most := -INF
		var least := INF
		for v in top:
			most = maxf(most, v)
			least = minf(least, v)
		if from.y > most + 2.0:
			density.fill(0)
			material.fill(DeepRock.SKY)
			return {"density": density, "material": material, "solid": true, "sky": true, "bare": true}
		if from.y + 15 > least - 24.0:
			kept = _kept(c)
	var floors := PackedByteArray()
	var air := _air(c, floors)
	var cut := not air.is_empty()
	var mouth := land.crags.has(Vector2i(c.x, c.z))
	var winding := noise[0]
	var crossing := noise[1]
	var veins := noise[2]
	var edge := is_footing(from) or is_footing(from + Vector3i.ONE * 15)
	var solid := true
	var sky := false
	var i := 0
	for y in range(from.y, from.y + 16):
		for z in range(from.z, from.z + 16):
			for x in range(from.x, from.x + 16):
				if edge and is_footing(Vector3i(x, y, z)):
					density[i] = 255
					material[i] = DeepRock.BEDROCK
					i += 1
					continue
				var d := 255.0
				var depth := 1000.0
				var whole := 1000.0 # points of rock from here up to where no cave may come
				if high:
					var k := (i & 255)
					depth = top[k] - y
					d = DeepRock.SURFACE + depth * level[k] * 100.0
					var square := in_square(x, z)
					var held := square and y > LID or kept and depth < kept[k]
					if d < DeepRock.SURFACE - 0.5:
						density[i] = maxi(0, roundi(d))
						material[i] = DeepRock.HELD_SKY if held else DeepRock.SKY
						sky = true
						i += 1
						continue
					if held:
						density[i] = mini(255, roundi(d))
						material[i] = DeepRock.BEDROCK
						i += 1
						continue
					whole = depth - 6.0
					if square:
						whole = minf(whole, LID - y)
				elif in_square(x, z):
					whole = LID - y
				# the layers do not meet on a ruled line
				var a := winding.get_noise_3d(x, y * 1.6, z)
				var layer := DeepRock.layer_of(mini(-1, y + int(a * 9.0)))
				var l := DeepRock.LAYERS[layer]
				var b := crossing.get_noise_3d(x, y * 1.6, z)
				var open: float = l.open
				if cut and floors[i]:
					open = -1.0
				elif whole < 12.0:
					open *= smoothstep(0.0, 12.0, whole)
				d = minf(d, DeepRock.SURFACE + (a * a + b * b - open) * 2600.0)
				if cut and air[i] < 1.0:
					# at a mouth the way comes out into the open; everywhere else the ground above stays whole
					d = minf(d, DeepRock.SURFACE + 200.0 * maxf(air[i], -0.5 * (depth if mouth else whole)))
				var dd := clampi(roundi(d), 0, 255)
				density[i] = dd
				if dd < DeepRock.SURFACE:
					solid = false
				var m := DeepRock.STONE
				if depth < SOIL_DEEP + 4.0 * a and depth > -1.0 and level[i & 255] > 0.8 and top[i & 255] < 90.0:
					m = DeepRock.SOIL
				elif depth > 5.0 and veins.get_noise_3d(x, y * 1.3, z) > l.rich:
					m = DeepRock.pick_ore(world_seed, l.ores, x, y, z)
				material[i] = m
				i += 1
	if cut:
		_fill(c, density, material)
	return {"density": density, "material": material, "solid": solid, "sky": sky, "bare": false}


## How many points deep the ground is held, for each of a chunk's 16 by 16 columns. Empty if nowhere.
func _kept(c: Vector3i) -> PackedByteArray:
	var out := PackedByteArray()
	var lo := Vector2(c.x, c.z) * 8.0
	var hi := lo + Vector2.ONE * 7.5
	var rounds: Array[Vector4] = []
	for t in _trunks(lo, hi):
		rounds.append(Vector4(t.x, t.y, 1.1, ROOTS * DeepRock.CELL))
	for h in holds:
		if h.x > lo.x - h.z and h.x < hi.x + h.z and h.y > lo.y - h.z and h.y < hi.y + h.z:
			rounds.append(h)
	if rounds.is_empty():
		return out
	out.resize(256)
	for j in 16:
		for i in 16:
			for r in rounds:
				if Vector2(lo.x + i * 0.5, lo.y + j * 0.5).distance_to(Vector2(r.x, r.y)) < r.z:
					out[j * 16 + i] = maxi(out[j * 16 + i], roundi(r.w / DeepRock.CELL))
	return out


## Metres from each point of a chunk to the nearest cave wall, below 0 inside, or empty where no cave comes near. `floors`
## is 1 wherever the rock carries somebody: no crack opens there.
func _air(c: Vector3i, floors: PackedByteArray) -> PackedFloat32Array:
	var corner := Vector3(c) * 8.0
	var shapes := net.near(corner - Vector3.ONE * 0.5, corner + Vector3.ONE * 8.0)
	if shapes.is_empty():
		return PackedFloat32Array()
	var air := PackedFloat32Array()
	air.resize(DeepRock.POINTS)
	air.fill(9.0)
	floors.resize(DeepRock.POINTS)
	var from := c * 16
	for s in shapes:
		if s.kind == CaveNet.OPEN:
			_carve(air, floors, s, from)
	for s in shapes:
		if s.kind == CaveNet.PILLAR:
			_stand(air, s, from)
	# first every bridge, then every way, so that no bridge bars one
	for s in shapes:
		if s.kind == CaveNet.WAY:
			_bridge(air, s, from)
	for s in shapes:
		if s.kind == CaveNet.WAY:
			_carve(air, floors, s, from)
	for s in shapes:
		if s.kind == CaveNet.PLUG:
			_stop(air, s, from)
	return air


## The points of a chunk that lie in a shape's box, as [first, last].
static func _box(s: CaveNet.Shape, from: Vector3i) -> Array[Vector3i]:
	return [
		(Vector3i((s.lo / DeepRock.CELL).ceil()) - from).clamp(Vector3i.ZERO, Vector3i.ONE * 16),
		(Vector3i((s.hi / DeepRock.CELL).floor()) - from).clamp(-Vector3i.ONE, Vector3i.ONE * 15),
	]


## Hollows out a room or a piece of a way: a flat floor under an arch.
func _carve(air: PackedFloat32Array, floors: PackedByteArray, s: CaveNet.Shape, from: Vector3i) -> void:
	var box := _box(s, from)
	var along := Vector2(s.b.x - s.a.x, s.b.z - s.a.z)
	var long := along.length_squared()
	var thin := minf(s.w, s.cap)
	for z in range(box[0].z, box[1].z + 1):
		for x in range(box[0].x, box[1].x + 1):
			var at := Vector2((from.x + x) * 0.5 - s.a.x, (from.z + z) * 0.5 - s.a.z)
			var ground := s.a.y
			var wide := s.w
			if s.kind == CaveNet.WAY:
				if at.dot(s.turn_a) < 0.0 or (at - along).dot(s.turn_b) > 0.0:
					continue
				var t := clampf(at.dot(along) / long, 0.0, 1.0) if long > 0.0 else 0.0
				ground = lerpf(s.a.y, s.b.y, t)
				at -= along * t
			else:
				var turn := at.angle()
				wide *= 1.0 + 0.1 * sin(2.0 * turn + s.lobes.x) + 0.05 * sin(3.0 * turn + s.lobes.y)
			var side := at.length() / wide
			if side > 2.0:
				continue
			ground += 0.12 * _rough.get_noise_2d(from.x + x, from.z + z)
			var carries := at.length() < wide + 0.8
			for y in range(box[0].y, box[1].y + 1):
				var up := (from.y + y) * 0.5 - ground
				var i := x + 16 * (z + 16 * y)
				if carries and up <= 0.0:
					floors[i] = 1
				var wall := (sqrt(side * side + up * up / (s.cap * s.cap)) - 1.0) * thin if up > 0.0 else (side - 1.0) * thin
				if wall < 1.2 and wall > -1.4:
					wall += 0.45 * _rough.get_noise_3d(from.x + x, from.y + y, from.z + z)
				air[i] = minf(air[i], maxf(wall, -up))


## A way over a hollow keeps its floor.
func _bridge(air: PackedFloat32Array, s: CaveNet.Shape, from: Vector3i) -> void:
	var box := _box(s, from)
	var along := Vector2(s.b.x - s.a.x, s.b.z - s.a.z)
	var long := along.length_squared()
	for z in range(box[0].z, box[1].z + 1):
		for x in range(box[0].x, box[1].x + 1):
			var at := Vector2((from.x + x) * 0.5 - s.a.x, (from.z + z) * 0.5 - s.a.z)
			if at.dot(s.turn_a) < 0.0 or (at - along).dot(s.turn_b) > 0.0:
				continue
			var t := clampf(at.dot(along) / long, 0.0, 1.0) if long > 0.0 else 0.0
			var out := (at - along * t).length() - s.w
			var ground := lerpf(s.a.y, s.b.y, t) + 0.12 * _rough.get_noise_2d(from.x + x, from.z + z)
			for y in range(box[0].y, box[1].y + 1):
				var up := (from.y + y) * 0.5 - ground
				if up <= 0.0:
					var i := x + 16 * (z + 16 * y)
					# thick under its middle, thin at its sides
					air[i] = maxf(air[i], minf(-up, minf(-out, 1.5 + up)))


## A pillar: a waist, and a foot and a head that spread into the floor and the roof.
func _stand(air: PackedFloat32Array, s: CaveNet.Shape, from: Vector3i) -> void:
	var box := _box(s, from)
	for z in range(box[0].z, box[1].z + 1):
		for x in range(box[0].x, box[1].x + 1):
			var out := Vector2((from.x + x) * 0.5 - s.a.x, (from.z + z) * 0.5 - s.a.z).length() - s.w
			if out > 1.0:
				continue
			for y in range(box[0].y, box[1].y + 1):
				var i := x + 16 * (z + 16 * y)
				var up := ((from.y + y) * 0.5 - s.a.y) / s.cap * 2.0 - 1.0
				air[i] = maxf(air[i], 0.9 * up * up * up * up - out + 0.35 * _rough.get_noise_3d(from.x + x, from.y + y, from.z + z))


## Loose earth in a way.
func _stop(air: PackedFloat32Array, s: CaveNet.Shape, from: Vector3i) -> void:
	var box := _box(s, from)
	for y in range(box[0].y, box[1].y + 1):
		for z in range(box[0].z, box[1].z + 1):
			for x in range(box[0].x, box[1].x + 1):
				var i := x + 16 * (z + 16 * y)
				air[i] = maxf(air[i], s.w - (Vector3(from + Vector3i(x, y, z)) * 0.5).distance_to(s.a))


## What the caves put into the rock: the live game's seams, and the loose earth in a way nobody should find.
func _fill(c: Vector3i, density: PackedByteArray, material: PackedByteArray) -> void:
	var corner := Vector3(c) * 8.0
	var from := c * 16
	for s in net.near(corner, corner + Vector3.ONE * 7.5):
		if s.kind != CaveNet.SEAM and s.kind != CaveNet.PLUG:
			continue
		var box := _box(s, from)
		for y in range(box[0].y, box[1].y + 1):
			for z in range(box[0].z, box[1].z + 1):
				for x in range(box[0].x, box[1].x + 1):
					var i := x + 16 * (z + 16 * y)
					if material[i] >= DeepRock.BEDROCK and material[i] != DeepRock.TIN or density[i] < DeepRock.SURFACE:
						continue
					var p := from + Vector3i(x, y, z)
					if (Vector3(p) * 0.5).distance_to(s.a) < s.w + 0.5 * _rough.get_noise_3d(p.x, p.y, p.z):
						material[i] = s.ore if s.kind == CaveNet.SEAM else DeepRock.SOIL
