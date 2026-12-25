class_name QuestPlaces
extends Node3D
## What the quests send people to look at, on the live map's own spots: Penn's hives, the first hearth stone, the timber
## patch on the Kingsbridge, the ruined shrine and the goblins' camp on stilts. Rocks, skeps, the camp's fire and its hides
## are models (data/models.json); the bridge, the huts and the posts are built here, for want of a model that fits.

const HIVES := Vector2(21.8, -13.6)
const HEARTH := Vector2(-34, 62)
const BRIDGE := Vector2(82, 0)
const SHRINE := Vector2(40.77, 115.4)
const CAMP := Vector2(-42, 96)
const CAMP_FOES: Array[Vector2] = [Vector2(-38.5, 93), Vector2(-45, 98.5), Vector2(-40.5, 101)]
## Where the forest leaves room: x, z, how far.
const CLEAR: Array[Vector3] = [Vector3(-34, 62, 6), Vector3(82, 0, 13)]

const SEEN := 170.0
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
	var wood: Array = []
	var skeps: Array = []
	for i in 3:
		var at := Vector3((i - 1) * 1.3, 0, (i % 2) * 0.5)
		wood.append([Kit.box(Vector3(0.95, 0.08, 0.85)), Transform3D(Basis(), at + Vector3(0, 0.5, 0))])
		for x: float in [-0.36, 0.36]:
			for z: float in [-0.3, 0.3]:
				wood.append([Kit.box(Vector3(0.09, 0.48, 0.09)), Transform3D(Basis(), at + Vector3(x, 0.24, z))])
		skeps.append(Transform3D(Basis(Vector3.UP, (i - 1) * 0.35).scaled(Vector3.ONE * (1.0 + 0.08 * (i % 2))), at + Vector3(0, 0.54, 0)))
	var here := ground(HIVES)
	_many("skep", here, skeps)
	_put(wood, here, Kit.TIMBER)
	Kit.block(self, Vector3(3.6, 1.3, 1.4), here + Vector3(0, 0.65, 0.2))


func _hearth() -> void:
	var here := ground(HEARTH)
	var rocks: Array = [Transform3D(Basis().scaled(Vector3(2.2, 2.9, 2.2)), Vector3(0, -1.0, 0))]
	for i in 9:
		var a := TAU * i / 9.0
		rocks.append(_rock(Vector3(cos(a) * 1.9, -0.1, sin(a) * 1.9), i, 0.6))
	_many("stone", here, rocks)
	# a flame cut in its face, and what still seems to glow in it
	var face := 0.42
	var cut: Array = [
		[Kit.tube(0.0, 0.17, 0.6, 5), Transform3D(Basis(), Vector3(0, 0.95, face + 0.02))], [Kit.tube(0.0, 0.1, 0.35, 5), Transform3D(Basis(Vector3.BACK, 0.35), Vector3(-0.2, 0.84, face))],
		[Kit.tube(0.0, 0.1, 0.35, 5), Transform3D(Basis(Vector3.BACK, -0.35), Vector3(0.2, 0.84, face))],
	]
	_put(cut, here, Kit.AMBER, 2.2)
	Kit.block(self, Vector3(1.6, 1.8, 1.1), here + Vector3(0, 0.9, 0))


func _bridge() -> void:
	var here := ground(BRIDGE)
	Kit.put(self, Kit.box(Vector3(9.0, 0.03, 24.0)), here + Vector3(0, 0.02, 0), Color("38405a"))
	var stone: Array = []
	var planks: Array = []
	var fallen: Array = []
	for s: float in [-1.0, 1.0]:
		stone.append([Kit.box(Vector3(3.6, 1.0, 5.2)), Transform3D(Basis(), Vector3(s * 5.3, 0.5, 0))])
		Kit.block(self, Vector3(3.6, 1.0, 5.2), here + Vector3(s * 5.3, 0.5, 0))
		for z: float in [-1.0, 1.0]:
			stone.append([Kit.box(Vector3(3.6, 0.8, 0.45)), Transform3D(Basis(), Vector3(s * 5.3, 1.4, z * 2.45))])
			Kit.block(self, Vector3(3.6, 0.8, 0.45), here + Vector3(s * 5.3, 1.4, z * 2.45))
			for k in 3:
				fallen.append(_rock(Vector3(s * (1.6 + k * 0.9), -0.15, z * (4.6 + (k % 2) * 1.1)), k + int(s * 2 + z + 3), 1.3 - 0.25 * k))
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
	_many("stone", here, fallen)
	_put(planks, here, PLANK)
	Kit.block(self, Vector3(7.4, 0.9, 4.6), here + Vector3(0, 0.5, 0))


func _shrine() -> void:
	var here := ground(SHRINE)
	# the altar: one long rock on its side, with a cap laid across it
	var rocks: Array = [
		Transform3D(Basis.from_euler(Vector3(0, 0.3, PI / 2)).scaled_local(Vector3(1.3, 2.6, 3.0)), Vector3(1.25, 0.35, 0.0)),
		Transform3D(Basis.from_euler(Vector3(PI / 2 + 0.05, 0.3 + PI / 2, 0.06)).scaled_local(Vector3(2.5, 2.9, 0.75)), Vector3(-1.4, 0.95, 0.45)),
	]
	for i in 8:
		var a := TAU * i / 8.0
		var web := SHRINE + Vector2(cos(a), sin(a)) * 9.5
		var tall := 2.4 + 1.3 * float((i * 5) % 8) / 8.0
		var foot := ground(web)
		var lean := Basis.from_euler(Vector3(0.08 * sin(i * 2.0), a + (i % 3) * 0.4, 0.09 * cos(i * 3.0)))
		rocks.append(Transform3D(lean.scaled_local(Vector3(1.55, tall * 1.4, 1.8)), foot - here + Vector3(0, -0.4 * tall, 0)))
		rocks.append(_rock(foot - here + Vector3(cos(a * 3.0), -0.1, sin(a * 5.0)) * 1.1, i, 0.7))
		Kit.block(self, Vector3(1.0, tall, 0.9), foot + Vector3(0, tall / 2, 0))
	_many("stone", here, rocks)
	Kit.block(self, Vector3(2.4, 1.1, 1.6), here + Vector3(0, 0.55, 0), 0.3)
	Kit.put(self, Kit.ball(0.16), here + Vector3(0, 1.25, 0), Color("9a7bd0"), Vector3.ZERO, 3.0)


func _camp() -> void:
	var here := ground(CAMP)
	var wood: Array = []
	var deck: Array = []
	var roof: Array = []
	var hides: Array = []
	for h: Vector3 in [Vector3(-5, 4, 0.4), Vector3(5, 5, -0.6), Vector3(0, -6, 1.6)]:
		var foot := ground(CAMP + Vector2(h.x, h.y))
		var at := Transform3D(Basis(Vector3.UP, h.z), foot - here)
		for x: float in [-1.3, 1.3]:
			for z: float in [-1.1, 1.1]:
				wood.append([Kit.tube(0.12, 0.15, 3.0, 5), at * Transform3D(Basis(Vector3.BACK, x * 0.04), Vector3(x, 1.4, z))])
		deck.append([Kit.box(Vector3(3.0, 0.15, 2.6)), at * Transform3D(Basis(), Vector3(0, 2.6, 0))])
		deck.append([Kit.box(Vector3(0.5, 0.06, 3.1)), at * Transform3D(Basis(Vector3.RIGHT, 0.95), Vector3(0, 1.3, 2.1))])
		hides.append(at * Transform3D(Basis(Vector3.UP, PI).scaled(Vector3.ONE * 0.62), Vector3(0, 2.68, 0.2)))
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
	# two more shelters on the ground, open to the fire
	for g: Vector2 in [Vector2(-6.2, -5.2), Vector2(6.4, -5.4)]:
		var foot := ground(CAMP + Vector2(g.x, g.y))
		var turn := atan2(here.x - foot.x, here.z - foot.z)
		hides.append(Transform3D(Basis(Vector3.UP, turn), foot - here))
		Kit.block(self, Vector3(2.4, 1.9, 1.6), foot + Vector3(0, 0.95, 0), turn)
	_many("hide", here, hides)
	_many("fire", here, [Transform3D(Basis(Vector3.UP, 0.5), Vector3.ZERO)])
	Kit.block(self, Vector3(1.5, 0.6, 1.5), here + Vector3(0, 0.3, 0))
	var flames: Array = []
	for i in 5:
		var tall := 0.62 - 0.09 * i
		flames.append([Kit.tube(0.0, 0.15 - 0.015 * i, tall, 5), Transform3D(Basis(Vector3.BACK, 0.12 * (i - 2)), Vector3(0.17 * cos(i * 2.4), 0.16 + tall / 2, 0.17 * sin(i * 2.4)))])
	_put(flames, here, Color("ff6a2a"), 3.5)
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
	Kit.put(self, Kit.merge(parts), at, color, Vector3.ZERO, glow).visibility_range_end = SEEN


## A loose rock lying as it fell.
static func _rock(at: Vector3, seed_: int, size: float) -> Transform3D:
	return Transform3D(Basis.from_euler(Vector3(1.3, seed_ * 2.1, 0.4 * sin(seed_ * 1.7))).scaled(Vector3.ONE * size * (0.8 + 0.2 * (seed_ % 3))), at)


## A model from art/places, as often as it is needed, in one draw.
func _many(what: String, at: Vector3, where: Array) -> void:
	var scene: Node = (load("res://art/places/%s.glb" % what) as PackedScene).instantiate()
	var copies := MultiMesh.new()
	copies.transform_format = MultiMesh.TRANSFORM_3D
	copies.mesh = (scene.find_children("*", "MeshInstance3D", true, false)[0] as MeshInstance3D).mesh
	scene.free()
	copies.instance_count = where.size()
	for i in where.size():
		copies.set_instance_transform(i, where[i])
	var m := StandardMaterial3D.new()
	m.roughness = 0.92
	m.cull_mode = BaseMaterial3D.CULL_DISABLED if what == "hide" else BaseMaterial3D.CULL_BACK
	var coat := "res://art/places/%s_coat.webp" % what
	if ResourceLoader.exists(coat):
		m.albedo_texture = load(coat)
	else:
		m.vertex_color_use_as_albedo = true
	var n := MultiMeshInstance3D.new()
	n.multimesh = copies
	n.material_override = m
	n.position = at
	n.visibility_range_end = SEEN
	add_child(n)
