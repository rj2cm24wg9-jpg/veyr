class_name Hearthfen
extends Node3D
## Hearthfen in greybox, laid out on the shipping village's own coordinates (web/src/game/world/overworld.ts), with the
## start of the Giant Forest, a diggable copper hill where the quarry road leaves, and Cookie's ring at the wood's edge.

const DIG_AT := Vector2(46, 0)
const RING_AT := Vector2(5, 62)
const HALF := 90.0
const FLOOR_DEEP := 12.0

var site: DigSite
var bell: Vector3
var wife: Vector3
var spawn: Vector3
var ring: Vector3
var digging: Vector3
var lid: Vector3
var foe_spots: Array[Vector3] = []


func _init() -> void:
	name = "Hearthfen"
	rotation.y = PI # the greybox was laid out facing Godot's -Z; the world faces +Z
	bell = _at(-4.5, 3)
	wife = _at(GameData.story.wifeAt.x, GameData.story.wifeAt.z)
	spawn = _at(1.5, -22)
	ring = _at(RING_AT.x, RING_AT.y)
	digging = _at(GameData.story.digging.x, GameData.story.digging.z)
	lid = _at(GameData.story.lid.x, GameData.story.lid.z)
	for p: Vector2 in [Vector2(-18, 46), Vector2(-14, 52), Vector2(24, 48)]:
		foe_spots.append(_at(p.x, p.y))


func _ready() -> void:
	site = DigSite.new()
	var hill := _at(DIG_AT.x, DIG_AT.y)
	var half := site.half_width()
	site.position += hill - Vector3(half.x, 0, half.y)
	add_child(site)
	_floor(hill, half - Vector2.ONE * 0.5)
	add_child(PaintedDusk.new())
	_village()
	_forest(hill, half)
	_ring()
	Batch.join(self)
	for spot: String in ["bell", "wife", "spawn", "ring", "digging", "lid"]:
		set(spot, -get(spot))
	for i in foe_spots.size():
		foe_spots[i] = -foe_spots[i]


static func _at(x: float, z: float) -> Vector3:
	return Vector3(-x, 0.0, -z)


# What every zone answers. The baked zones answer the same four.

## Where the ground is, ignoring anything built on it or dug out of it.
func height_at(_x: float, _z: float) -> float:
	return 0.0


## "grass", "path", "stone", "wood", "sand", "snow", "mud" or "water"
func surface_at(x: float, _z: float) -> String:
	return "path" if absf(x) < 2.2 else "grass"


## The height of the water's face there, or -INF where there is none.
func water_at(_x: float, _z: float) -> float:
	return -INF


## The walkable ground, x and z.
func bounds() -> Rect2:
	return Rect2(-HALF, -HALF, HALF * 2, HALF * 2)


## The ground is four slabs round the dig site, so there is a real hole there to dig down into.
func _floor(hill: Vector3, half: Vector2) -> void:
	var x0 := hill.x - half.x
	var x1 := hill.x + half.x
	var z0 := hill.z - half.y
	var z1 := hill.z + half.y
	for r: Rect2 in [
		Rect2(-HALF, -HALF, x0 + HALF, HALF * 2), Rect2(x1, -HALF, HALF - x1, HALF * 2),
		Rect2(x0, -HALF, x1 - x0, z0 + HALF), Rect2(x0, z1, x1 - x0, HALF - z1),
	]:
		var size := Vector3(r.size.x, FLOOR_DEEP, r.size.y)
		var at := Vector3(r.get_center().x, -FLOOR_DEEP / 2, r.get_center().y)
		block_view(size, at, Kit.MOSS)
	for s: float in [-1.0, 1.0]:
		Kit.block(self, Vector3(1, 12, HALF * 2), Vector3(s * HALF, 6, 0))
		Kit.block(self, Vector3(HALF * 2, 12, 1), Vector3(0, 6, s * HALF))


func block_view(size: Vector3, at: Vector3, color: Color) -> void:
	Kit.block(self, size, at)
	Kit.put(self, Kit.box(size), at, color)


func _village() -> void:
	# x, z, width, depth, turn, thatch
	for h: Array in [
		[-12, -13, 6.2, 4.6, PI / 2 + 0.25, true], [-11.5, 10, 7, 5, PI / 2 - 0.08, false], [-18.5, -1, 5.4, 4.4, PI / 2 + 0.15, true],
		[-19, 16.5, 6, 4.6, PI / 2 + 0.55, true], [14.5, -7, 6, 4.8, -PI / 2 - 0.12, false], [20.5, 7.5, 5.2, 4.4, -PI / 2 + 0.3, true],
		[12, 19.5, 5.6, 4.4, PI + 0.2, true], [-8.5, 23, 4.2, 3.8, PI - 0.4, false],
	]:
		Kit.house(self, _at(h[0], h[1]), Vector2(h[2], h[3]), h[4] + PI, h[5])
	# the road: north to the forest, east to the quarry
	for p: Array in [[1.0, 14.0, 3.2, 100.0], [17.0, 0.5, 28.0, 3.0]]:
		var at := _at(p[0], p[1])
		Kit.put(self, Kit.box(Vector3(p[2], 0.04, p[3])), at + Vector3(0, 0.02, 0), Color("7a6450"))
	# the bell with no rope
	for s: float in [-1.1, 1.1]:
		Kit.put(self, Kit.box(Vector3(0.28, 3.6, 0.28)), bell + Vector3(s, 1.8, 0), Kit.TIMBER)
	Kit.put(self, Kit.box(Vector3(2.9, 0.28, 0.34)), bell + Vector3(0, 3.6, 0), Kit.TIMBER)
	Kit.put(self, Kit.tube(0.22, 0.55, 0.85), bell + Vector3(0, 2.95, 0), Kit.GOLD)
	Kit.block(self, Vector3(2.6, 3.6, 0.4), bell + Vector3(0, 1.8, 0))
	# the well, the forge and the stall
	var well := _at(-3.6, -6)
	Kit.put(self, Kit.tube(1.0, 1.1, 0.9, 12), well + Vector3(0, 0.45, 0), Kit.STONE)
	Kit.put(self, Kit.tube(0.05, 1.5, 0.9, 4), well + Vector3(0, 2.7, 0), Kit.SOOT)
	for s: float in [-0.95, 0.95]:
		Kit.put(self, Kit.box(Vector3(0.14, 2.0, 0.14)), well + Vector3(s, 1.4, 0), Kit.TIMBER)
	Kit.block(self, Vector3(2, 1.2, 2), well + Vector3(0, 0.6, 0))
	var forge := _at(10.5, 7.5)
	Kit.put(self, Kit.box(Vector3(2.0, 1.1, 1.6)), forge + Vector3(0, 0.55, 0), Kit.STONE)
	Kit.put(self, Kit.box(Vector3(1.3, 0.12, 1.0)), forge + Vector3(0, 1.12, 0), Color("ff6a2a"), Vector3.ZERO, 5.0)
	Kit.put(self, Kit.box(Vector3(4.6, 0.2, 4.0)), forge + Vector3(0, 3.1, 0), Kit.SOOT, Vector3(0.12, 0, 0))
	Kit.block(self, Vector3(2, 1.2, 1.6), forge + Vector3(0, 0.6, 0))
	Kit.lamp(self, forge + Vector3(1.9, 0, 1.6), 3.0)
	# the miner's wife, behind a table laid for two
	Kit.put(self, Kit.box(Vector3(1.0, 0.1, 1.7)), wife + Vector3(-1.1, 0.8, 0), Kit.TIMBER)
	for s: float in [-0.4, 0.4]:
		Kit.put(self, Kit.tube(0.16, 0.09, 0.1), wife + Vector3(-1.1, 0.9, s), Kit.COPPER)
	figure(self, wife, Color("6b4a5e"), PI / 2)
	for p: Vector2 in [Vector2(-7, -16), Vector2(4.5, 2.5), Vector2(-13, 4), Vector2(15, 1.8), Vector2(3.6, 27), Vector2(28, 2.4)]:
		Kit.lamp(self, _at(p.x, p.y))
	# palisade, open where the roads pass
	var stake := Kit.tube(0.02, 0.2, 3.0, 5)
	var at: Array[Transform3D] = []
	for i in 210:
		var a := TAU * i / 210.0
		if [0.0, PI, -PI / 2, PI / 2].any(func(g: float) -> bool: return absf(angle_difference(a, g)) < 0.12):
			continue
		at.append(Transform3D(Basis(), Vector3(sin(a) * 30.0, 1.4 + 0.15 * sin(i * 2.7), cos(a) * 30.0)))
		if i % 3 == 0:
			Kit.block(self, Vector3(3.0, 3, 0.5), Vector3(sin(a) * 30.0, 1.5, cos(a) * 30.0), a)
	_many(stake, at, Kit.TIMBER)
	# The Second Bell's old digging, and the lid caught in the wheel ruts
	Kit.put(self, Kit.box(Vector3(2.6, 0.5, 1.6)), digging + Vector3(0, 0.2, 0.9), Color("6d5a49"), Vector3(0.3, 0.4, 0))
	for s: float in [-0.25, 0.25]:
		Kit.put(self, Kit.tube(0.09, 0.07, 0.16), digging + Vector3(s, 0.1, -0.3), Kit.BONE)
	Kit.put(self, Kit.tube(0.22, 0.22, 0.04), lid + Vector3(0, 0.08, 0), Kit.GOLD, Vector3(0.3, 0, 0.2), 0.5)


func _forest(hill: Vector3, half: Vector2) -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 1234
	# nothing grows on top of what is there to be gathered, read or walked through
	var clear: Array[Vector2] = []
	for what: String in ["nodes", "shrines", "finds", "caches"]:
		for row: Dictionary in Places.table(what):
			if row.zone == "over" and row.get("x") != null:
				clear.append(Vector2(row.x, row.z).clamp(Vector2.ONE * -78.0, Vector2.ONE * 78.0))
	for row: Dictionary in Places.table("portals"):
		if row.from == "over":
			clear.append(Vector2(row.x, row.z).clamp(Vector2.ONE * -78.0, Vector2.ONE * 78.0))
	var trunks: Array[Transform3D] = []
	var crowns: Array[Transform3D] = []
	for i in 520:
		var p := Vector3(r.randf_range(-HALF + 3, HALF - 3), 0, r.randf_range(-HALF + 3, HALF - 3))
		var web := Vector2(-p.x, -p.z)
		if web.length() < 35.0 or web.distance_to(RING_AT) < 15.0 or (absf(web.x - 1.0) < 5.0 and web.y > 0.0):
			continue
		if absf(p.x - hill.x) < half.x + 3.0 and absf(p.z - hill.z) < half.y + 3.0:
			continue
		if p.distance_to(digging) < 5.0 or p.distance_to(lid) < 4.0 or foe_spots.any(func(f: Vector3) -> bool: return f.distance_to(p) < 5.0):
			continue
		if clear.any(func(c: Vector2) -> bool: return c.distance_to(web) < 4.0):
			continue
		var s := r.randf_range(0.8, 1.5)
		var turn := Basis(Vector3.UP, r.randf() * TAU).scaled(Vector3.ONE * s)
		trunks.append(Transform3D(turn, p + Vector3(0, 2.2 * s, 0)))
		for k in 3:
			crowns.append(Transform3D(turn.scaled(Vector3.ONE * (1.0 - 0.24 * k)), p + Vector3(0, (4.0 + 1.9 * k) * s, 0)))
		Kit.block(self, Vector3(0.7 * s, 5, 0.7 * s), p + Vector3(0, 2.5, 0))
	_many(Kit.tube(0.22, 0.38, 4.4, 7), trunks, Color("453642"))
	_many(Kit.tube(0.0, 2.3, 3.4, 8), crowns, Color("4a5236"), true)


func _ring() -> void:
	Kit.put(self, Kit.tube(11.0, 11.0, 0.06, 40), ring + Vector3(0, 0.03, 0), Color("6a5a63"))
	for i in 12:
		var a := TAU * i / 12.0
		var at := ring + Vector3(sin(a), 0, cos(a)) * 12.0
		Kit.put(self, Kit.box(Vector3(1.0, 1.6 + (i % 3) * 0.5, 0.7)), at + Vector3(0, 0.8, 0), Kit.STONE, Vector3(0.08, a, 0.05))
		if i % 3 == 1:
			Kit.lamp(self, ring + Vector3(sin(a), 0, cos(a)) * 10.8, 2.6)


static func figure(parent: Node3D, at: Vector3, cloth: Color, turn := 0.0) -> Node3D:
	var n := Node3D.new()
	n.position = at
	n.rotation.y = turn
	n.set_meta(&"loose", true)
	parent.add_child(n)
	Kit.put(n, Kit.tube(0.2, 0.42, 1.35, 9), Vector3(0, 0.68, 0), cloth)
	Kit.put(n, Kit.ball(0.17), Vector3(0, 1.52, 0), Color("c99a78"))
	Kit.put(n, Kit.tube(0.04, 0.25, 0.42, 8), Vector3(0, 1.66, 0.03), cloth.darkened(0.25))
	return n


func _many(mesh: Mesh, at: Array[Transform3D], color: Color, leaves := false) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = at.size()
	for i in at.size():
		mm.set_instance_transform(i, at[i])
	var n := MultiMeshInstance3D.new()
	n.multimesh = mm
	n.material_override = Sway.paint(color) if leaves else Kit.paint(color)
	add_child(n)
