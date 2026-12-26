class_name MineRock
extends RefCounted
## The rock of the Lanternvein, what the miners stood in it and what grows there (web world/cave.ts, world/zones/mine.ts):
## a floor, and a roof that domes up from the walls; the light of the lamps and crystals is baked into all of it, so nothing
## has to be lit in play. `work` may run on a thread; `raise` then stands it all up in one go.

const STEP := 0.75
const PAD := 3.0
const CHUNKS := 6
const WALL_STEP := 0.25
const SEEN := 60.0
const GLOOM := Vector3(0.2, 0.19, 0.26) ## the dimmest any of the rock is
const TIMBER := Color("8c6750")
const RAIL_TIMBER := Color("725a4d")
const IRON := Color("635b5a")
const POST := Color("6b4e36")

class Glow:
	var at: Vector3
	var paint: Vector3
	var reach: float
	var power: float

	func _init(at_: Vector3, colour: Color, reach_: float, power_: float) -> void:
		at = at_
		var c := colour.srgb_to_linear().lerp(colour, 0.4) # as painted light, not as a red lamp: the picture is graded warm already
		paint = Vector3(c.r, c.g, c.b)
		reach = reach_
		power = power_

## A distance to the nearest wall for every corner of a grid: more inside, less in the rock (web world/caveField.ts).
class Field:
	var nx: int
	var nz: int
	var step: float
	var x0: float
	var z0: float
	var d := PackedFloat32Array()

	func _init(floor_: MineShape.Floor, step_: float, pad: float) -> void:
		step = step_
		var b := MineShape.bounds
		x0 = b.minX - pad
		z0 = b.minZ - pad
		nx = ceili((b.maxX - b.minX + pad * 2.0) / step) + 1
		nz = ceili((b.maxZ - b.minZ + pad * 2.0) / step) + 1
		var open := PackedByteArray()
		open.resize(nx * nz)
		for j in nz:
			for i in nx:
				open[j * nx + i] = 1 if floor_.open(x0 + i * step, z0 + j * step) else 0
		var inner := _pass(open, 1)
		var outer := _pass(open, 0)
		d.resize(nx * nz)
		for k in d.size():
			d[k] = inner[k] - step * 0.5 if inner[k] > 0.0 else step * 0.5 - outer[k]

	func _pass(open: PackedByteArray, want: int) -> PackedFloat32Array:
		var o := PackedFloat32Array()
		o.resize(nx * nz)
		var over := step * sqrt(2.0)
		for k in o.size():
			o[k] = 1e6 if open[k] == want else 0.0
		for j in nz:
			for i in nx:
				var k := j * nx + i
				var v := o[k]
				if v == 0.0:
					continue
				if i:
					v = minf(v, o[k - 1] + step)
				if j:
					v = minf(v, o[k - nx] + step)
					if i:
						v = minf(v, o[k - nx - 1] + over)
					if i < nx - 1:
						v = minf(v, o[k - nx + 1] + over)
				o[k] = v
		for j in range(nz - 1, -1, -1):
			for i in range(nx - 1, -1, -1):
				var k := j * nx + i
				var v := o[k]
				if v == 0.0:
					continue
				if i < nx - 1:
					v = minf(v, o[k + 1] + step)
				if j < nz - 1:
					v = minf(v, o[k + nx] + step)
					if i < nx - 1:
						v = minf(v, o[k + nx + 1] + over)
					if i:
						v = minf(v, o[k + nx - 1] + over)
				o[k] = v
		return o

	func at(x: float, z: float) -> float:
		var fx := clampf((x - x0) / step, 0.0, nx - 1.001)
		var fz := clampf((z - z0) / step, 0.0, nz - 1.001)
		var i := int(fx)
		var j := int(fz)
		var u := fx - i
		var v := fz - j
		var k := j * nx + i
		return lerpf(lerpf(d[k], d[k + 1], u), lerpf(d[k + nx], d[k + nx + 1], u), v)


var glows: Array[Glow] = []
var _floor := MineShape.Floor.new()
var _field: Field
var _noise := FastNoiseLite.new()
var _seams := MineShape.seams()
var _shell: Array[ArrayMesh] = []
var _ground := PackedVector3Array() ## the triangles one stands on and is stopped by
var _roof := PackedVector3Array() ## and those only the camera is stopped by
## kind -> [[where, its colour, the light on it], ...]
var _things: Dictionary[String, Array] = {}
var _posts: Array[Vector4] = [] ## what is round and solid: x, y, z and how wide
var _lamps: Array[Vector3] = []


func work() -> void:
	_noise.noise_type = FastNoiseLite.TYPE_VALUE
	_noise.frequency = 1.0
	_noise.fractal_octaves = 3
	_noise.seed = 7
	_field = Field.new(_floor, STEP, PAD)
	_timber()
	var gems := _crystals()
	var caps := _caps()
	_carve()
	_walls()
	_dress(gems, caps)


# ------------------------------------------------------------------ light

## The light that falls on a place of the mine.
func light_at(at: Vector3) -> Vector3:
	var out := GLOOM
	for g in glows:
		if absf(at.z - g.at.z) >= g.reach:
			continue
		var far := at.distance_to(g.at)
		if far < g.reach:
			var k := 1.0 - far / g.reach
			out += g.paint * (g.power * k * k / (1.0 + far * far * 0.06))
	return out


# ------------------------------------------------------------------ rock

func is_open(x: float, z: float) -> bool:
	return _floor.open(x, z)


func _n(x: float, z: float) -> float:
	return clampf(0.5 + 0.55 * _noise.get_noise_2d(x, z), 0.0, 1.0)


static func vault(d: float, cap: float) -> float:
	return 1.7 + d * 1.55 if d <= 0.0 else 1.7 + (cap - 1.7) * (1.0 - exp(-d / maxf(0.6, cap * 0.32)))


func roof_at(x: float, z: float) -> float:
	var h := vault(_field.at(x, z), MineShape.headroom(x, z))
	var lumpy := (_n(x * 0.21 + 7.0, z * 0.21 - 7.0) - 0.5) * 1.5 + (_n(x * 0.9 + 7.0, z * 0.9) - 0.5) * 0.45
	return MineShape.floor_at(x, z) + h + lumpy * clampf((h - 1.2) / 2.5, 0.0, 1.0)


func _carve() -> void:
	var f := _field
	var spots: Array[PackedVector3Array] = [PackedVector3Array(), PackedVector3Array()]
	var paints: Array[PackedColorArray] = [PackedColorArray(), PackedColorArray()]
	var lights: Array[PackedVector3Array] = [PackedVector3Array(), PackedVector3Array()]
	for roof in 2:
		var least := -2.0 - STEP * 2.0
		spots[roof].resize(f.d.size())
		paints[roof].resize(f.d.size())
		lights[roof].resize(f.d.size())
		for k in f.d.size():
			if f.d[k] < least:
				continue
			var x := f.x0 + (k % f.nx) * STEP
			var z := f.z0 + floorf(float(k) / f.nx) * STEP
			var y := 0.0
			if roof:
				# the grid is shaken so that walls are not ruled on graph paper
				var gx := x
				x += (_n(gx * 0.7 + 38.0, z * 0.7) - 0.5) * STEP * 0.7
				z += (_n(gx * 0.7, z * 0.7 + 54.0) - 0.5) * STEP * 0.7
				y = roof_at(x, z)
			else:
				y = MineShape.floor_at(x, z) + (_n(x * 0.8, z * 0.8 + 5.0) - 0.5) * 0.07
			var rise := y - MineShape.floor_at(x, z)
			# bands in the wall, damp and dark near the floor
			var shade := 0.92 + (_n(x * 0.5 + 3.0, z * 0.5) - 0.5) * 0.4
			if roof:
				shade = 0.84 + 0.2 * sin(rise * 2.6 + _n(x * 0.3, z * 0.3) * 5.0) + (_n(x * 1.7, z * 1.7 + rise) - 0.5) * 0.3
				shade *= 0.72 + 0.28 * minf(1.0, rise / 2.0)
			var c := MineShape.rock(x, z) * shade
			c.a = 1.0
			spots[roof][k] = Vector3(x, y, z)
			paints[roof][k] = c
			lights[roof][k] = light_at(Vector3(x, y, z))
	var each := ceili(float(f.nz) / CHUNKS)
	for n in CHUNKS:
		var pos := PackedVector3Array()
		var nor := PackedVector3Array()
		var col := PackedColorArray()
		var lit := PackedFloat32Array()
		for j in range(n * each, mini(f.nz - 1, (n + 1) * each)):
			for i in f.nx - 1:
				var k := j * f.nx + i
				var most := maxf(maxf(f.d[k], f.d[k + 1]), maxf(f.d[k + f.nx], f.d[k + f.nx + 1]))
				for roof in 2:
					if most < (-1.7 if roof else -1.2):
						continue
					var q := [k, k + f.nx, k + 1, k + 1, k + f.nx, k + f.nx + 1] if roof else [k, k + 1, k + f.nx, k + 1, k + f.nx + 1, k + f.nx]
					for t: int in [0, 3]:
						var a := spots[roof][q[t]]
						var b := spots[roof][q[t + 1]]
						var c := spots[roof][q[t + 2]]
						var up := (c - a).cross(b - a).normalized()
						for m in 3:
							var v: int = q[t + m]
							pos.append(spots[roof][v])
							nor.append(up)
							col.append(paints[roof][v])
							var l := lights[roof][v]
							lit.append_array([l.x, l.y, l.z])
							(_roof if roof else _ground).append(spots[roof][v])
		if pos.is_empty():
			continue
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = pos
		arrays[Mesh.ARRAY_NORMAL] = nor
		arrays[Mesh.ARRAY_COLOR] = col
		arrays[Mesh.ARRAY_CUSTOM0] = lit
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
		_shell.append(mesh)


## What stops a walker: upright where the floor's edge runs, for the leaning rock would carry them up.
func _walls() -> void:
	var f := Field.new(_floor, WALL_STEP, 1.0)
	for j in f.nz - 1:
		for i in f.nx - 1:
			var k := j * f.nx + i
			var c := [f.d[k], f.d[k + 1], f.d[k + f.nx + 1], f.d[k + f.nx]]
			var at := [Vector2(i, j), Vector2(i + 1, j), Vector2(i + 1, j + 1), Vector2(i, j + 1)]
			var cut: Array[Vector2] = []
			for e in 4:
				var a: float = c[e]
				var b: float = c[(e + 1) % 4]
				if (a > 0.0) != (b > 0.0):
					cut.append((at[e] as Vector2).lerp(at[(e + 1) % 4], a / (a - b)))
			for n in range(0, cut.size() - 1, 2):
				var p := Vector2(f.x0, f.z0) + cut[n] * WALL_STEP
				var q := Vector2(f.x0, f.z0) + cut[n + 1] * WALL_STEP
				var y := MineShape.floor_at(p.x, p.y)
				var lo := Vector3(0, y - 1.5, 0)
				var hi := Vector3(0, y + 9.0, 0)
				var u := Vector3(p.x, 0, p.y)
				var v := Vector3(q.x, 0, q.y)
				_ground.append_array([u + lo, v + lo, v + hi, u + lo, v + hi, u + hi])


# ------------------------------------------------------------------ what stands in it

func _near_seam(x: float, z: float, far: float) -> bool:
	return _seams.any(func(s: Dictionary) -> bool: return Vector2(s.x - x, s.z - z).length() < far)


func _add(kind: String, where: Transform3D, paint: Color, lit_at := Vector3.INF) -> void:
	if not _things.has(kind):
		_things[kind] = []
	_things[kind].append([where, paint, where.origin if lit_at == Vector3.INF else lit_at])


func _box(on: Transform3D, size: Vector3, at: Vector3, paint: Color, kind := "timber") -> void:
	_add(kind, on * Transform3D(Basis.from_scale(size), at), paint.srgb_to_linear())


func _on(x: float, z: float, turn := 0.0) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, turn), Vector3(x, MineShape.floor_at(x, z), z))


## The props, the lamps, the old rails and the way out.
func _timber() -> void:
	for z0 in range(4, 85, 10):
		var z := float(z0)
		for v: float in [0.0, 1.8, -1.8]:
			if not _seams.any(func(s: Dictionary) -> bool: return absf(s.z - z0 - v) < 1.5):
				z = z0 + v
				break
		var on := _on(MineShape.center(z), z)
		var w := MineShape.width(z) - 1.25
		for s: float in [-1.0, 1.0]:
			_box(on, Vector3(0.34, 3.6, 0.42), Vector3(s * w, 1.8, 0), TIMBER)
		_box(on, Vector3(2.0 * w + 0.7, 0.32, 0.46), Vector3(0, 3.72, 0), TIMBER)
		var side := -1.0 if z0 % 20 < 10 else 1.0
		var lz := z + 1.4
		var beside := func(s: float) -> float: return MineShape.center(lz) + s * (MineShape.width(lz) - 1.6)
		if _near_seam(beside.call(side), lz, 2.2) and not _near_seam(beside.call(-side), lz, 2.2):
			side = -side
		_lamp(beside.call(side), lz, -PI / 2 if side > 0 else PI / 2)
	for i in MineShape.chambers.size():
		var c: Dictionary = MineShape.chambers[i]
		_lamp(c.x + (-1.0 if i == 0 else 1.0) * c.r * 0.55, c.z)
	var step: float = MineShape.line.STEP
	var z := 4.0
	while z < 63.0:
		var x := MineShape.center(z) - 1.0
		var on := _on(x, z, atan2(MineShape.center(z + 1.0) - MineShape.center(z), 1.0))
		_box(on, Vector3(1.6, 0.1, 0.22), Vector3(0, 0.06, 0), RAIL_TIMBER)
		for s: float in [-1.0, 1.0]:
			_box(on, Vector3(0.065, 0.08, 1.76), Vector3(s * 0.52, 0.1, 0), IRON)
		z += step
	var door := Transform3D(Basis(), Vector3(0, 0, 0.55))
	for s: float in [-1.0, 1.0]:
		_box(door, Vector3(0.4, 3.9, 0.5), Vector3(s * 1.75, 1.95, 0), TIMBER)
	_box(door, Vector3(4.3, 0.4, 0.55), Vector3(0, 4.0, 0), TIMBER)
	_box(door, Vector3(3.1, 3.7, 0.08), Vector3(0, 1.9, -0.3), Color("dfeaff"), "day")
	glows.append(Glow.new(Vector3(0, 2.6, 0.4), Color("cfe0f4"), 15.0, 1.5))


func _lamp(x: float, z: float, turn := 0.0) -> void:
	var on := _on(x, z, turn)
	_box(on, Vector3(0.16, 2.8, 0.16), Vector3(0, 1.4, 0), POST)
	_box(on, Vector3(0.1, 0.1, 0.7), Vector3(0, 2.7, 0.3), POST)
	_add("lantern", on * Transform3D(Basis(), Vector3(0, 2.62, 0.6)), Color.WHITE)
	var at := on * Vector3(0, 2.1, 0.6)
	_lamps.append(at)
	glows.append(Glow.new(at, _colour("LAMP"), 13.0, 1.7))
	_posts.append(Vector4(x, on.origin.y, z, 0.2))


static func _colour(name: String) -> Color:
	return Color.hex((int(GameData.table("world_places").mine[name]) << 8) | 0xff)


## From a point of the floor until the rock stops you: a spot just short of the wall.
func _to_wall(x: float, z: float, a: float, back := 0.3) -> Vector2:
	var way := Vector2(cos(a), sin(a))
	var s := 0.0
	while s < 14.0 and MineShape.inside(x + way.x * (s + 0.12), z + way.y * (s + 0.12)):
		s += 0.12
	return Vector2(x, z) + way * maxf(0.0, s - back)


## Every crystal in the mine, [x, z, colour, size, which way it leans]: landmarks, where the web game has them.
func _crystals() -> Array[Array]:
	var r := MineShape.Dice.new(40117)
	var out: Array[Array] = []
	var on_wall := func(x: float, z: float, a: float, colour: String, size: float) -> void:
		var w := _to_wall(x, z, a)
		if not _near_seam(w.x, w.y, 1.5):
			out.append([w.x, w.y, colour, size, a + PI])
	for g: Array in [[32.5, -1], [39.0, 1], [50.5, -1], [56.0, 1]]:
		on_wall.call(MineShape.center(g[0]), g[0], 0.0 if g[1] > 0 else PI, "PALE", 0.7 + r.roll() * 0.3)
	var z := 61.5
	while z < 86.0:
		var a := (0.0 if roundi(z) % 2 else PI) + (r.roll() - 0.5) * 0.5
		var colour := "MAGENTA" if r.roll() < 0.25 else "VIOLET"
		on_wall.call(MineShape.center(z), z, a, colour, 0.8 + r.roll() * 0.6)
		z += 3.4
	var ring := func(c: Dictionary, angles: Array, colours: Array, lo: float, hi: float) -> void:
		for a: float in angles:
			var turn := a + (r.roll() - 0.5) * 0.25
			var colour: String = colours[int(r.roll() * colours.size())]
			on_wall.call(c.x, c.z, turn, colour, lo + r.roll() * (hi - lo))
	ring.call(MineShape.chambers[2], [0.4, -1.1], ["PALE"], 0.8, 1.1)
	ring.call(MineShape.chambers[3], [2.2, 3.3, 4.3, 1.2], ["VIOLET", "VIOLET", "PALE"], 0.9, 1.5)
	ring.call(MineShape.chambers[4], [0.2, 1.3, -0.9, 2.1], ["VIOLET", "MAGENTA"], 0.9, 1.4)
	var lake := MineShape.lake
	ring.call(lake, [0.0, 0.75, 1.45, 2.1, -0.7, -1.4, -2.1], ["TEAL", "TEAL", "PALE"], 0.9, 1.6)
	for g: Array in [[0.9, -0.6, 1.25], [-0.6, 1.3, 0.8], [1.9, 1.2, 0.7]]:
		out.append([lake.x + g[0], lake.z + g[1], "TEAL", g[2], r.roll() * 6.28])
	var hollow := MineShape.hollow
	ring.call(hollow, [0.2, 0.95, 1.7, 2.5, 3.3, 4.1, -0.6], ["AMETHYST", "AMETHYST", "ROSE"], 0.9, 1.5)
	out.append([hollow.x + 0.5, hollow.z + 0.3, "AMETHYST", 1.7, 0.0])
	on_wall.call(-11.2, 34.0, PI * 0.9, "AMETHYST", 0.55)
	for c in out:
		glows.append(Glow.new(Vector3(c[0], MineShape.floor_at(c[0], c[1]) + 0.7 * c[3], c[1]), _colour(c[2]), 5.5 + 3.5 * c[3], 1.5 + 0.5 * c[3]))
	return out


## Glow-caps, in the damp places.
func _caps() -> Array[Array]:
	var r := MineShape.Dice.new(9241)
	var out: Array[Array] = []
	for g: Array in [[5.2, 65.7, 1.4], [6.6, 66.1, -1.5], [7.4, 64.6, -2.2], [7.2, 67.6, 2.3], [8.3, 69.1, 2.0], [12.4, 62.6, -1.2],
		[13.6, 67.4, 0.3], [-11.0, 35.2, 0.4], [-13.6, 37.2, 3.0], [-3.0, 70.0, 3.1], [9.5, 49.5, 1.2], [2.5, 77.0, -2.6]]:
		var w := _to_wall(g[0], g[1], g[2], 0.35)
		out.append([w.x, w.y, 0.8 + r.roll() * 0.7, r.roll() * 6.28])
		glows.append(Glow.new(Vector3(w.x, MineShape.floor_at(w.x, w.y) + 0.3, w.y), _colour("SPORE"), 3.2, 0.8))
	return out


func _dress(gems: Array[Array], caps: Array[Array]) -> void:
	var r := MineShape.Dice.new(73121)
	var f := func(x: float, z: float) -> float: return MineShape.floor_at(x, z)
	var stand := func(kind: String, x: float, y: float, z: float, wide: float, high: float, tint: float, tall: float) -> void:
		var paint := MineShape.rock(x, z) * tint
		paint.a = 1.0
		_add(kind, Transform3D(Basis(Vector3.UP, r.roll() * TAU).scaled_local(Vector3(wide, high, wide)), Vector3(x, y, z)), paint, Vector3(x, y + tall * high * 0.5, z))
	for c: Array in [[-3.4, 12.2, 1.0], [-9.8, 24.6, 1.15], [9.7, 47.5, 1.1], [-8.9, 61.3, 1.25], [-9.2, 66.8, 1.0], [7.5, 82.8, 1.05], [12.7, 63.5, 0.9]]:
		if _near_seam(c[0], c[1], 1.8) or _field.at(c[0], c[1]) < 0.9:
			continue
		var y: float = f.call(c[0], c[1])
		stand.call("column_a", c[0], y - 0.1, c[1], c[2], (roof_at(c[0], c[1]) - y + 0.5) / 5.2, 1.25, 5.2)
		_posts.append(Vector4(c[0], y, c[1], 0.5 * c[2]))
	var b := MineShape.bounds
	var scatter := func(want: int, tries: int, ok: Callable, put: Callable) -> void:
		var n := 0
		for i in tries:
			if n >= want:
				return
			var x: float = b.minX + r.roll() * (b.maxX - b.minX)
			var z: float = b.minZ + r.roll() * (b.maxZ - b.minZ)
			var d := _field.at(x, z)
			if d > 0.0 and ok.call(x, z, d):
				put.call(x, z, d)
				n += 1
	# from the roof wherever it is high enough to keep them over one's head
	scatter.call(130, 4000, func(x: float, z: float, d: float) -> bool: return d > 0.7 and roof_at(x, z) - f.call(x, z) > 3.5, func(x: float, z: float, _d: float) -> void:
		var top := roof_at(x, z)
		var room: float = top - f.call(x, z) - 2.7
		var long := r.roll() < 0.45 and room > 1.2
		var tall := 2.1 if long else 1.05
		var size := minf((0.55 if long else 0.6) + r.roll() * 0.9, room / tall)
		stand.call("stalactite_a" if long else "stalactite_b", x, top + 0.3 - tall * size, z, size * (0.8 + r.roll() * 0.5), size, 1.15, tall))
	# at the foot of the walls, off the seams and the rails and out of the squeezes
	var clear := func(x: float, z: float) -> bool:
		return not MineShape.tight(x, z) and not _near_seam(x, z, 1.7) and Vector2(x, z - 3.0).length() > 4.0 \
			and not _lamps.any(func(l: Vector3) -> bool: return Vector2(l.x - x, l.z - z).length() < 1.1)
	scatter.call(95, 6000, func(x: float, z: float, d: float) -> bool: return d > 0.25 and d < 1.3 and clear.call(x, z), func(x: float, z: float, d: float) -> void:
		var tall := r.roll() < 0.4
		var size := 0.55 + r.roll() * 0.85
		stand.call("stalagmite_a" if tall else "stalagmite_b", x, f.call(x, z) - 0.08, z, size, size, 1.15, 1.0)
		if d > 0.7 and size > 0.95:
			_posts.append(Vector4(x, f.call(x, z), z, 0.24 * size)))
	# two stand across the mouth of the crawl: one has to mean to go behind them
	for g: Array in [[-9.0, 30.9, 1.25], [-9.9, 31.3, 0.95], [-8.5, 31.9, 0.7]]:
		stand.call("stalagmite_a", g[0], f.call(g[0], g[1]) - 0.08, g[1], g[2], g[2], 1.15, 1.0)
	var fallen := func(x: float, z: float, least: float, most: float) -> void:
		var size := least + r.roll() * most
		stand.call("rubble_a", x, f.call(x, z) - 0.03, z, size, size, 1.2, 0.4)
	scatter.call(60, 4000, func(x: float, z: float, d: float) -> bool: return d > 0.2 and d < 1.7 and clear.call(x, z), func(x: float, z: float, _d: float) -> void: fallen.call(x, z, 0.7, 1.1))
	scatter.call(18, 3000, func(x: float, z: float, d: float) -> bool: return d > 0.4 and z > 71.0 and absf(x - 5.0) < 5.0 and not _near_seam(x, z, 1.5), func(x: float, z: float, _d: float) -> void: fallen.call(x, z, 0.9, 1.3))
	for c in gems:
		var colour := _colour(c[2])
		var size: float = c[3]
		var lean := 0.2 + r.roll() * 0.25
		# the big one leans out from the wall, small ones crowd its foot
		var turn := Basis.from_euler(Vector3(-cos(c[4]) * lean, r.roll() * TAU, sin(c[4]) * lean))
		_add("crystal_b" if size > 1.05 else "crystal_a", Transform3D(turn.scaled_local(Vector3.ONE * size), Vector3(c[0], f.call(c[0], c[1]) - 0.05 - 0.06 * size, c[1])), colour)
		for i in 3 if size > 1.0 else 2:
			var a := r.roll() * 6.28
			var d := (0.35 + r.roll() * 0.5) * size
			var x: float = c[0] + cos(a) * d
			var z: float = c[1] + sin(a) * d
			if _field.at(x, z) < -0.5:
				continue
			_add("crystal_c" if i else "crystal_a", Transform3D(Basis(Vector3.UP, r.roll() * TAU).scaled_local(Vector3.ONE * size * (0.5 + r.roll() * 0.4)), Vector3(x, f.call(x, z) - 0.04, z)), colour)
	for c in caps:
		_add("mushroom_a", Transform3D(Basis(Vector3.UP, c[3]).scaled_local(Vector3.ONE * c[2]), Vector3(c[0], f.call(c[0], c[1]) - 0.02, c[1])), _colour("SPORE"))


# ------------------------------------------------------------------ standing it up

const GLOWS: Array[String] = ["crystal_a", "crystal_b", "crystal_c", "mushroom_a"]

## The body only the camera is stopped by: a walker has to be told to leave it be.
var roof_body: StaticBody3D


func raise(on: Node3D) -> void:
	var rock := paint(true)
	for mesh in _shell:
		var n := MeshInstance3D.new()
		n.mesh = mesh
		n.material_override = rock
		_place(n, on)
	var plain := paint(false)
	var glow := ShaderMaterial.new()
	glow.shader = load("res://shaders/cave_glow.gdshader")
	for kind in _things:
		var many := MultiMesh.new()
		many.transform_format = MultiMesh.TRANSFORM_3D
		many.use_colors = true
		many.use_custom_data = true
		var look: Material = plain
		match kind:
			"timber":
				many.mesh = Kit.box(Vector3.ONE)
				look = paint(false, true)
			"day":
				many.mesh = Kit.box(Vector3.ONE)
				look = Kit.paint(Color("aebfd8"), 0.55)
			"lantern":
				many.mesh = Models.mesh("caves/lantern")
				var lit := many.mesh.surface_get_material(0).duplicate() as StandardMaterial3D
				lit.emission_enabled = true
				lit.emission = Color("ff9d4a")
				lit.emission_energy_multiplier = 1.6
				look = lit
			_:
				many.mesh = CaveKit.shape(kind)
				if kind in GLOWS:
					look = glow
		var all: Array = _things[kind]
		many.instance_count = all.size()
		for i in all.size():
			var l := light_at(all[i][2])
			many.set_instance_transform(i, all[i][0])
			many.set_instance_color(i, all[i][1])
			many.set_instance_custom_data(i, Color(l.x, l.y, l.z))
		var n := MultiMeshInstance3D.new()
		n.multimesh = many
		n.material_override = look
		_place(n, on)
	_water(on)
	var body := StaticBody3D.new()
	body.add_child(_faces(_ground))
	for p in _posts:
		var c := CylinderShape3D.new()
		c.radius = p.w
		c.height = 1.4 # the camera goes over it
		var s := CollisionShape3D.new()
		s.shape = c
		s.position = Vector3(p.x, p.y + 0.7, p.z)
		body.add_child(s)
	on.add_child(body)
	roof_body = StaticBody3D.new()
	roof_body.add_child(_faces(_roof))
	on.add_child(roof_body)
	_shell.clear()
	_things.clear()
	_ground = PackedVector3Array()
	_roof = PackedVector3Array()


## A material for what the mine's own light falls on.
static func paint(shell: bool, timber := false) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/mine_rock.gdshader")
	m.set_shader_parameter("shell", shell)
	m.set_shader_parameter("timber", timber)
	return m


## On a layer of its own: its light is in it, and the light that is held to a walker leaves it alone.
static func _place(n: GeometryInstance3D, on: Node3D) -> void:
	n.layers = 2
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	on.add_child(n)


static func _faces(all: PackedVector3Array) -> CollisionShape3D:
	var shape := ConcavePolygonShape3D.new()
	shape.backface_collision = true
	shape.set_faces(all)
	var c := CollisionShape3D.new()
	c.shape = shape
	return c


## The Still Water: a sheet with the colour of the crystals round it.
func _water(on: Node3D) -> void:
	var lake := MineShape.lake
	var l := light_at(Vector3(lake.x, MineShape.lake_level + 0.5, lake.z))
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.1, 0.27, 0.31, 0.84).linear_to_srgb()
	m.albedo_color.a = 0.84
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.roughness = 0.08
	m.emission_enabled = true
	l /= 1.0 + maxf(l.x, maxf(l.y, l.z))
	m.emission = Color(0.1 * l.x, 0.27 * l.y, 0.31 * l.z).linear_to_srgb()
	m.emission_energy_multiplier = 0.7
	var n := MeshInstance3D.new()
	n.mesh = Kit.tube(lake.r + 1.4, lake.r + 1.4, 0.02, 40)
	n.material_override = m
	n.position = Vector3(lake.x, MineShape.lake_level, lake.z)
	_place(n, on)
