class_name LandRock
extends DeepSource
## The rock under a land, up to its grass: soil, stone and the five layers' ores (DeepRock), winding cracks, and the caves of
## CaveNet cut through it. Points above the ground are SKY.

const SHAPE := 2 ## raise it if anything here ever grows another rock
const ROOF := 160 ## 80 m up: higher than any hill
const SOIL_DEEP := 7.0
const WHOLE := 6.0 ## points under the grass where no crack opens
const CRUST := 3.0 ## and no cave, but for a mouth

var land: CaveLand
var net: CaveNet
var holds: LandHolds ## the ground nobody may break: no crack opens in it either
var _rough := FastNoiseLite.new()
var _lo := Vector2i.ZERO ## the land's sides, in points: from here
var _hi := Vector2i.ZERO ## to before here


func _init(p_seed: int, p_land: CaveLand, p_holds: LandHolds) -> void:
	super(p_seed)
	land = p_land
	holds = p_holds
	net = CaveNet.new(world_seed, land, holds)
	_lo = Vector2i((land.bounds.position / DeepRock.CELL).ceil())
	_hi = Vector2i((land.bounds.end / DeepRock.CELL).floor())
	_rough.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	_rough.fractal_type = FastNoiseLite.FRACTAL_NONE
	_rough.seed = (world_seed + 977) & 0x7fffffff
	_rough.frequency = 0.17


func shape() -> int:
	return SHAPE


func in_world(c: Vector3i) -> bool:
	return c.y < ROOF / 16 and c.y >= -DeepRock.DEPTH / 16 and c.x * 16 < _hi.x and c.x * 16 + 16 > _lo.x and c.z * 16 < _hi.y and c.z * 16 + 16 > _lo.y


func is_footing(p: Vector3i) -> bool:
	return p.y >= ROOF or p.y < 3 - DeepRock.DEPTH or is_side(p.x, p.z)


## The last metre and a half before the land's end.
func is_side(x: int, z: int) -> bool:
	return x < _lo.x + 3 or z < _lo.y + 3 or x >= _hi.x - 3 or z >= _hi.y - 3


func is_held(p: Vector3i) -> bool:
	return is_footing(p) or holds.why(Vector2(p.x, p.z) * DeepRock.CELL, depth_at(p)) != ""


## How many metres of ground are over a point; less than nothing above it.
func depth_at(p: Vector3i) -> float:
	return land.height(p.x * DeepRock.CELL, p.z * DeepRock.CELL) - p.y * DeepRock.CELL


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
	var high := from.y + 15 > -40
	var top := PackedFloat32Array()
	var level := PackedFloat32Array()
	if high:
		var t := land.tops(Vector2i(c.x, c.z))
		top = t[0]
		level = t[1]
		var most := -INF
		for v in top:
			most = maxf(most, v)
		if from.y > most + 2.0:
			density.fill(0)
			material.fill(DeepRock.SKY)
			return {"density": density, "material": material, "solid": true, "sky": true, "bare": true}
	var kept := _kept(c)
	var floors := PackedByteArray()
	var air := _air(c, floors)
	var cut := not air.is_empty()
	var mouth := land.opens.has(Vector2i(c.x, c.z))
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
				var d := 255.0
				var depth := 1000.0 # points of ground over this one
				var k := i & 255
				if high:
					depth = top[k] - y
					d = DeepRock.SURFACE + depth * level[k] * 100.0
					if d < DeepRock.SURFACE - 0.5:
						density[i] = maxi(0, roundi(d))
						material[i] = DeepRock.SKY
						sky = true
						i += 1
						continue
				if edge and is_footing(Vector3i(x, y, z)):
					density[i] = 255
					material[i] = DeepRock.BEDROCK
					i += 1
					continue
				# the layers do not meet on a ruled line
				var a := winding.get_noise_3d(x, y * 1.6, z)
				var layer := DeepRock.layer_of(mini(-1, y + int(a * 9.0)))
				var l := DeepRock.LAYERS[layer]
				var b := crossing.get_noise_3d(x, y * 1.6, z)
				var open: float = l.open
				# points of rock from here up to where no crack may come
				var whole := depth - (maxf(WHOLE, kept[k]) if kept else WHOLE)
				if whole > 0.0 and not (cut and floors[i]):
					if whole < 12.0:
						open *= smoothstep(0.0, 12.0, whole)
					d = minf(d, DeepRock.SURFACE + (a * a + b * b - open) * 2600.0)
				if cut and air[i] < 1.0:
					# at a mouth the way comes out into the open; everywhere else the ground above stays whole
					d = minf(d, DeepRock.SURFACE + 200.0 * maxf(air[i], -0.5 * (depth if mouth else depth - CRUST)))
				var dd := clampi(roundi(d), 0, 255)
				density[i] = dd
				if dd < DeepRock.SURFACE:
					solid = false
				var m := DeepRock.STONE
				if depth < SOIL_DEEP + 4.0 * a and level[k] > 0.8 and top[k] < 90.0:
					m = DeepRock.SOIL
				elif depth > 5.0 and veins.get_noise_3d(x, y * 1.3, z) > l.rich:
					m = DeepRock.pick_ore(world_seed, l.ores, x, y, z)
				material[i] = m
				i += 1
	if cut:
		_fill(c, density, material)
	return {"density": density, "material": material, "solid": solid, "sky": sky, "bare": false}


## How many points deep the ground is kept, for each of a chunk's 16 by 16 columns. Empty if nowhere.
func _kept(c: Vector3i) -> PackedFloat32Array:
	var out := PackedFloat32Array()
	if holds.any(Vector2i(c.x, c.z)):
		out.resize(256)
		for i in 256:
			out[i] = holds.deep(Vector2(c.x * 8.0 + (i & 15) * 0.5, c.z * 8.0 + (i >> 4) * 0.5)) / DeepRock.CELL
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


## Hollows out a room or a piece of a way: a floor, walls that rise fast, and a vault (CaveNet.wall and roof).
func _carve(air: PackedFloat32Array, floors: PackedByteArray, s: CaveNet.Shape, from: Vector3i) -> void:
	var box := _box(s, from)
	var along := Vector2(s.b.x - s.a.x, s.b.z - s.a.z)
	var long := along.length_squared()
	var bend := maxf(0.6, s.cap * 0.32)
	for z in range(box[0].z, box[1].z + 1):
		for x in range(box[0].x, box[1].x + 1):
			var at := Vector2((from.x + x) * 0.5 - s.a.x, (from.z + z) * 0.5 - s.a.z)
			var ground := s.a.y
			var in_ := s.w
			if s.kind == CaveNet.WAY:
				if at.dot(s.turn_a) < 0.0 or (at - along).dot(s.turn_b) > 0.0:
					continue
				var t := clampf(at.dot(along) / long, 0.0, 1.0) if long > 0.0 else 0.0
				ground = lerpf(s.a.y, s.b.y, t)
				in_ -= (at - along * t).length()
			else:
				var out := at.length()
				in_ = CaveNet.wall(s.w, s.lobes, at.angle() - s.turned) - out
				if s.pool > 0.0:
					ground -= s.pool * (1.0 - smoothstep(s.w * 0.3, s.w * 0.85, out))
			if in_ < -2.4:
				continue
			ground += 0.12 * _rough.get_noise_2d(from.x + x, from.z + z)
			var roof := CaveNet.roof(in_, s.cap)
			var lean := 1.55 if in_ <= 0.0 else (s.cap - 1.7) / bend * exp(-in_ / bend)
			var share := 1.0 / sqrt(1.0 + lean * lean)
			for y in range(box[0].y, box[1].y + 1):
				var up := (from.y + y) * 0.5 - ground
				var i := x + 16 * (z + 16 * y)
				if up <= 0.0 and in_ > -1.5:
					floors[i] = 1
				var wall := (up - roof) * share
				if wall < 1.2 and wall > -1.4:
					wall += 0.4 * _rough.get_noise_3d(from.x + x, from.y + y, from.z + z)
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


## Rock left standing in a way.
func _stop(air: PackedFloat32Array, s: CaveNet.Shape, from: Vector3i) -> void:
	var box := _box(s, from)
	for y in range(box[0].y, box[1].y + 1):
		for z in range(box[0].z, box[1].z + 1):
			for x in range(box[0].x, box[1].x + 1):
				var i := x + 16 * (z + 16 * y)
				air[i] = maxf(air[i], s.w - (Vector3(from + Vector3i(x, y, z)) * 0.5).distance_to(s.a))


## What the caves put into the rock: the live game's seams, and the ore that shuts a way.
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
					var m := material[i]
					if density[i] < DeepRock.SURFACE or m == DeepRock.BEDROCK or m == DeepRock.SKY or s.kind == CaveNet.SEAM and m > DeepRock.TIN:
						continue
					var p := from + Vector3i(x, y, z)
					if (Vector3(p) * 0.5).distance_to(s.a) < s.w + 0.5 * _rough.get_noise_3d(p.x, p.y, p.z):
						material[i] = s.ore
