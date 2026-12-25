class_name QuestPlaces
extends Node3D
## What the quests send people to look at, in greybox, on the live map's own spots: Penn's hives, the first hearth stone,
## the timber patch on the Kingsbridge, the ruined shrine and the goblins' camp on stilts.

const HIVES := Vector2(21.8, -13.6)
const HEARTH := Vector2(-34, 62)
const BRIDGE := Vector2(82, 0)
const SHRINE := Vector2(40.77, 115.4)
const CAMP := Vector2(-42, 96)
const CAMP_FOES: Array[Vector2] = [Vector2(-38.5, 93), Vector2(-45, 98.5), Vector2(-40.5, 101)]
## Where the forest leaves room: x, z, how far.
const CLEAR: Array[Vector3] = [Vector3(-34, 62, 6), Vector3(82, 0, 13)]

const PLANK := Color("a08a6c")

var shape: WildsShape


static func make(shape_: WildsShape) -> QuestPlaces:
	var q := QuestPlaces.new()
	q.shape = shape_
	q.name = "QuestPlaces"
	return q


## The point on the ground, in the village or out in the hills.
func ground(web: Vector2) -> Vector3:
	var at := GameData.from_web(web.x, web.y)
	at.y = maxf(0.0, shape.height(at.x, at.z))
	return at


func _ready() -> void:
	_hives()
	_hearth()
	_bridge()
	_shrine()
	_camp()


func _hives() -> void:
	var straw: Array = []
	var wood: Array = []
	for i in 3:
		var at := Vector3((i - 1) * 1.3, 0, (i % 2) * 0.5)
		wood.append([Kit.box(Vector3(0.9, 0.5, 0.8)), Transform3D(Basis(), at + Vector3(0, 0.25, 0))])
		for k in 4:
			straw.append([Kit.tube(0.34 - 0.09 * k, 0.4 - 0.07 * k, 0.2, 10), Transform3D(Basis(), at + Vector3(0, 0.6 + 0.19 * k, 0))])
	var here := ground(HIVES)
	_put(straw, here, Kit.THATCH)
	_put(wood, here, Kit.TIMBER)
	Kit.block(self, Vector3(3.6, 1.3, 1.4), here + Vector3(0, 0.65, 0.2))


func _hearth() -> void:
	var here := ground(HEARTH)
	var stone: Array = [[Kit.tube(0.75, 0.95, 1.7, 7), Transform3D(Basis(Vector3.RIGHT, 0.08), Vector3(0, 0.8, 0))]]
	for i in 9:
		var a := TAU * i / 9.0
		stone.append([Kit.tube(0.2, 0.3, 0.35, 6), Transform3D(Basis(Vector3.UP, a), Vector3(cos(a) * 1.9, 0.14, sin(a) * 1.9))])
	_put(stone, here, Kit.STONE)
	# a flame cut in its face, and what still seems to glow in it
	var cut: Array = [
		[Kit.tube(0.0, 0.17, 0.6, 5), Transform3D(Basis(), Vector3(0, 0.95, 0.83))], [Kit.tube(0.0, 0.1, 0.35, 5), Transform3D(Basis(Vector3.BACK, 0.35), Vector3(-0.2, 0.84, 0.82))],
		[Kit.tube(0.0, 0.1, 0.35, 5), Transform3D(Basis(Vector3.BACK, -0.35), Vector3(0.2, 0.84, 0.82))],
	]
	_put(cut, here, Kit.AMBER, 2.2)
	Kit.block(self, Vector3(1.6, 1.8, 1.6), here + Vector3(0, 0.9, 0))


func _bridge() -> void:
	var here := ground(BRIDGE)
	Kit.put(self, Kit.box(Vector3(9.0, 0.03, 24.0)), here + Vector3(0, 0.02, 0), Color("38405a"))
	var stone: Array = []
	var planks: Array = []
	for s: float in [-1.0, 1.0]:
		stone.append([Kit.box(Vector3(3.6, 1.0, 5.2)), Transform3D(Basis(), Vector3(s * 5.3, 0.5, 0))])
		Kit.block(self, Vector3(3.6, 1.0, 5.2), here + Vector3(s * 5.3, 0.5, 0))
		for z: float in [-1.0, 1.0]:
			stone.append([Kit.box(Vector3(3.6, 0.8, 0.45)), Transform3D(Basis(), Vector3(s * 5.3, 1.4, z * 2.45))])
			Kit.block(self, Vector3(3.6, 0.8, 0.45), here + Vector3(s * 5.3, 1.4, z * 2.45))
			stone.append([Kit.box(Vector3(0.9, 0.8, 0.7)), Transform3D(Basis.from_euler(Vector3(0.4, s, z * 0.3)), Vector3(s * 2.4, 0.25, z * 5.5))])
		# the way up: long and low
		var slope := Basis(Vector3.BACK, -s * atan(1.0 / 4.0))
		stone.append([Kit.box(Vector3(4.3, 0.4, 5.2)), Transform3D(slope, Vector3(s * 9.0, 0.3, 0))])
		var ramp := Kit.block(self, Vector3(4.3, 0.4, 5.2), here + Vector3(s * 9.0, 0.3, 0))
		ramp.basis = slope
	for i in 11:
		planks.append([Kit.box(Vector3(0.58, 0.12, 4.4)), Transform3D(Basis(Vector3.UP, (i % 2) * 0.05), Vector3(-3.2 + i * 0.64, 0.95 - sin(i / 10.0 * PI) * 0.1, 0))])
	for z: float in [-1.0, 1.0]:
		planks.append([Kit.box(Vector3(7.2, 0.08, 0.08)), Transform3D(Basis(), Vector3(0, 1.75, z * 2.1))])
		for k in 3:
			planks.append([Kit.box(Vector3(0.14, 1.0, 0.14)), Transform3D(Basis(), Vector3((k - 1) * 3.0, 1.3, z * 2.1))])
		Kit.block(self, Vector3(7.2, 1.4, 0.2), here + Vector3(0, 1.4, z * 2.25))
	_put(stone, here, Kit.STONE)
	_put(planks, here, PLANK)
	Kit.block(self, Vector3(7.4, 0.9, 4.6), here + Vector3(0, 0.5, 0))


func _shrine() -> void:
	var here := ground(SHRINE)
	var stone: Array = [[Kit.box(Vector3(2.4, 0.9, 1.5)), Transform3D(Basis(Vector3.UP, 0.3), Vector3(0, 0.4, 0))], [Kit.box(Vector3(2.8, 0.25, 1.9)), Transform3D(Basis.from_euler(Vector3(0.05, 0.3, 0.06)), Vector3(0, 0.95, 0))]]
	for i in 8:
		var a := TAU * i / 8.0
		var web := SHRINE + Vector2(cos(a), sin(a)) * 9.5
		var tall := 2.2 + 1.1 * float((i * 5) % 8) / 8.0
		var foot := ground(web)
		stone.append([Kit.tube(0.42, 0.55, tall, 8), Transform3D(Basis.from_euler(Vector3(0.06 * sin(i * 2.0), a, 0.07 * cos(i * 3.0))), foot - here + Vector3(0, tall / 2 - 0.2, 0))])
		Kit.block(self, Vector3(0.9, tall, 0.9), foot + Vector3(0, tall / 2, 0))
	_put(stone, here, Kit.STONE)
	Kit.block(self, Vector3(2.4, 1.1, 1.6), here + Vector3(0, 0.55, 0), 0.3)
	Kit.put(self, Kit.ball(0.16), here + Vector3(0, 1.25, 0), Color("9a7bd0"), Vector3.ZERO, 3.0)


func _camp() -> void:
	var here := ground(CAMP)
	var wood: Array = []
	var deck: Array = []
	var roof: Array = []
	for h: Vector3 in [Vector3(-5, 4, 0.4), Vector3(5, 5, -0.6), Vector3(0, -6, 1.6)]:
		var foot := ground(CAMP + Vector2(h.x, h.y))
		var at := Transform3D(Basis(Vector3.UP, h.z), foot - here)
		for x: float in [-1.3, 1.3]:
			for z: float in [-1.1, 1.1]:
				wood.append([Kit.tube(0.12, 0.15, 3.0, 5), at * Transform3D(Basis(Vector3.BACK, x * 0.04), Vector3(x, 1.4, z))])
		deck.append([Kit.box(Vector3(3.0, 0.15, 2.6)), at * Transform3D(Basis(), Vector3(0, 2.6, 0))])
		deck.append([Kit.box(Vector3(0.5, 0.06, 3.1)), at * Transform3D(Basis(Vector3.RIGHT, 0.95), Vector3(0, 1.3, 2.1))])
		deck.append([Kit.box(Vector3(1.8, 1.0, 0.05)), at * Transform3D(Basis(), Vector3(0, 3.15, 1.3))])
		roof.append([Kit.tube(0.0, 2.4, 2.2, 6), at * Transform3D(Basis(), Vector3(0, 4.4, 0))])
		Kit.block(self, Vector3(3.0, 5.0, 2.6), foot + Vector3(0, 2.4, 0), h.z)
	var bone: Array = []
	for t: Vector2 in [Vector2(7, -2), Vector2(-7, -1), Vector2(2, 8)]:
		var foot := ground(CAMP + t) - here
		wood.append([Kit.tube(0.08, 0.1, 2.4, 5), Transform3D(Basis(), foot + Vector3(0, 1.2, 0))])
		bone.append([Kit.ball(0.22), Transform3D(Basis(), foot + Vector3(0, 2.5, 0))])
		bone.append([Kit.box(Vector3(0.8, 0.08, 0.08)), Transform3D(Basis(Vector3.BACK, 0.3), foot + Vector3(0, 2.0, 0))])
	_put(wood, here, Kit.TIMBER)
	_put(deck, here, PLANK.darkened(0.2))
	_put(roof, here, Kit.THATCH.darkened(0.15))
	_put(bone, here, Kit.BONE)
	Kit.put(self, Kit.tube(0.0, 0.45, 0.6, 6), here + Vector3(0, 0.3, 0), Color("ff6a2a"), Vector3.ZERO, 5.0)
	var fire := OmniLight3D.new()
	fire.position = here + Vector3(0, 1.4, 0)
	fire.light_color = Color("ff9d4a")
	fire.light_energy = 3.0
	fire.omni_range = 13.0
	fire.distance_fade_enabled = true
	fire.distance_fade_begin = 50.0
	add_child(fire)


## One mesh, one draw, seen from as far as it is worth walking to.
func _put(parts: Array, at: Vector3, color: Color, glow := 0.0) -> void:
	Kit.put(self, Kit.merge(parts), at, color, Vector3.ZERO, glow).visibility_range_end = 170.0
