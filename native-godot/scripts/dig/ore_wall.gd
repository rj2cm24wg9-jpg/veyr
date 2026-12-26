class_name OreWall
extends StaticBody3D
## The fall of stones, packed with ore, that shuts a cave's mouth (the web game's ore walls: VEINS in data/mining.ts, drawn by
## buildFind in Game.ts). Only its look and what it bars: whether it still stands is LandField's to say.

const WIDE := 6.6 ## the way in is a low arch, widest at its floor
const HIGH := 4.2
const THICK := 1.4
const IN := 1.0 ## how far in from the opening its middle is
const ORE := Color("c8843a")
const SEEN := 90.0
## Rows of boulders from the ground up: how high, how far to each side, how many.
const ROWS := [[0.3, 2.5, 5], [1.15, 2.0, 4], [2.0, 1.35, 3], [2.8, 0.55, 2]]

static var _nugget: ArrayMesh
static var _shine: StandardMaterial3D


static func make(m: CaveLand.Mouth) -> OreWall:
	var out := OreWall.new()
	out.name = "OreWall_" + m.id
	out.transform = m.frame()
	return out


func _init() -> void:
	collision_layer = 2 # a pick takes it for rock
	collision_mask = 0
	var box := BoxShape3D.new()
	box.size = Vector3(WIDE, HIGH, THICK)
	var shape := CollisionShape3D.new()
	shape.shape = box
	shape.position = Vector3(0, HIGH / 2.0 - 0.3, IN)
	add_child(shape)
	var stones: Array[Transform3D] = []
	var nuggets: Array[Transform3D] = []
	var n := 0
	for row: Array in ROWS:
		for i in int(row[2]):
			var side: float = lerpf(-row[1], row[1], i / float(row[2] - 1))
			var at := Vector3(side, row[0], IN - 0.25 * absf(sin(n * 2.4)))
			stones.append(_lying(at, n, 1.7 - 0.12 * (n % 3)))
			nuggets.append(Transform3D(Basis.from_euler(Vector3(n, n * 2.0, n * 3.0)), at + Vector3(0.3 * sin(n * 1.9), 0.25, -0.72)))
			n += 1
	# what rolled out before it
	for i in 6:
		stones.append(_lying(Vector3(-2.2 + i * 0.9, 0.0, -0.6 - 0.35 * (i % 3)), i + 20, 0.55 + 0.1 * (i % 3)))
	add_child(CaveKit.many(CaveKit.boulder(), CaveKit.stone(), stones, SEEN))
	add_child(CaveKit.many(_nugget_mesh(), _shine, nuggets, SEEN))


static func _lying(at: Vector3, seed_: int, size: float) -> Transform3D:
	var b := Basis.from_euler(Vector3(1.2 + 0.4 * sin(seed_ * 2.3), seed_ * 2.1, 0.5 * sin(seed_ * 1.7))).scaled(Vector3.ONE * size)
	return Transform3D(b, at - b * Vector3(0, 0.45, 0)) # round its own middle, not its foot


static func _nugget_mesh() -> ArrayMesh:
	if _nugget == null:
		_nugget = Kit.gem(0.16)
		_shine = StandardMaterial3D.new()
		_shine.albedo_color = ORE
		_shine.metallic = 0.7
		_shine.roughness = 0.4
		_shine.emission_enabled = true
		_shine.emission = Color("5a2c08")
		_shine.emission_energy_multiplier = 0.5
	return _nugget
