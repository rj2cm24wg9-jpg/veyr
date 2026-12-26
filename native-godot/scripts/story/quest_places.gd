class_name QuestPlaces
extends Node3D
## What the quests send people to look at, on the live map's own spots: Penn's hives, the stone of the first hearth, the timber
## patch on the Kingsbridge, the ruined shrine and the goblins' camp on stilts. Rocks, skeps, the camp's fire and its hides
## are models (data/models.json); the bridge, the huts and the posts are built here, for want of a model that fits.

const HIVES: Array[Vector2] = [Vector2(19, -12.5), Vector2(21, -14), Vector2(22.6, -11.6), Vector2(20.2, -15.8)]
const HEARTH := "s_over_first" ## the live game's rune stone where the first hearth was lit
const BRIDGE := Vector2(82, 0)
const SHRINE := Vector2(40, 114)
const CAMP := Vector2(-42, 96)
## The live camp's three goblins. Two of its spots are under a hut, whose stilts are solid here: those stand just outside it.
const CAMP_FOES: Array[Vector2] = [Vector2(-39, 93), Vector2(-45, 98.5), Vector2(-40.5, 101)]
## Where the forest leaves room: x, z, how far.
const CLEAR: Array[Vector3] = [Vector3(-34, 62, 6), Vector3(82, 0, 13)]

const SEEN := 170.0
const PLANK := Color("a08a6c")

var shape: WildsShape
var hearth: Dictionary ## that stone's row: where it stands and what is carved on it

var _rune: MeshInstance3D
var _rune_high := 0.0
var _age := 0.0


static func make(shape_: WildsShape) -> QuestPlaces:
	var q := QuestPlaces.new()
	q.shape = shape_
	q.name = "QuestPlaces"
	for f: Dictionary in GameData.table("explore").explore.FINDS:
		if f.id == HEARTH:
			q.hearth = f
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
	if get_tree().root.find_child("VillageLook", true, false): # the painted village has its own
		return
	var here := ground(HIVES[0])
	var wood: Array = []
	var skeps: Array = []
	for i in HIVES.size():
		var at := ground(HIVES[i])
		wood.append([Kit.tube(0.4, 0.4, 0.6, 8), Transform3D(Basis(), at - here + Vector3(0, 0.3, 0))])
		skeps.append(Transform3D(Basis(Vector3.UP, i * 1.3), at - here + Vector3(0, 0.6, 0)))
		Kit.block(self, Vector3(0.8, 1.2, 0.8), at + Vector3(0, 0.6, 0))
	_many("skep", here, skeps)
	_put(wood, here, Kit.TIMBER)


## A slab on a flat foot, with a ring of light in its face, turned as in the live game (Game.ts, buildFind).
func _hearth() -> void:
	var here := ground(Vector2(hearth.x, hearth.z))
	var turn := Basis(Vector3.UP, fmod(hearth.x * 7.3 + hearth.z * 3.1, 6.28) + PI)
	_many("stone", here, [
		Transform3D(turn.scaled_local(Vector3(1.44, 2.85, 1.31)), Vector3(0, -0.37, 0)),
		Transform3D(turn.scaled_local(Vector3(1.85, 0.48, 2.25)), Vector3(0, -0.12, 0)),
	])
	Kit.block(self, Vector3(1.0, 2.4, 0.7), here + Vector3(0, 1.2, 0), turn.get_euler().y)
	var ring := TorusMesh.new()
	ring.inner_radius = 0.165
	ring.outer_radius = 0.235
	ring.rings = 14
	ring.ring_segments = 6
	_rune = Kit.put(self, ring, here + turn * Vector3(0, 1.35, 0.33), Color("8fd8ff"))
	_rune_high = _rune.position.y
	_rune.basis = turn * Basis(Vector3.RIGHT, PI / 2)
	_rune.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_rune.visibility_range_end = SEEN
	var light := StandardMaterial3D.new()
	light.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	light.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	light.albedo_color = Color("8fd8ff")
	_rune.material_override = light


## The ring of light breathes until the stone has been read.
func glow(on: bool) -> void:
	_rune.visible = on
	set_process(on)


func _process(dt: float) -> void:
	_age += dt
	_rune.position.y = _rune_high + 0.06 * sin(_age * 2.0)
	(_rune.material_override as StandardMaterial3D).albedo_color.a = 0.55 + 0.35 * sin(_age * 3.0)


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


## Six broken columns, one beam still up, an altar with a candle burning, and a ring of standing stones round it all: the
## live ruin's own places and heights.
func _shrine() -> void:
	var here := ground(SHRINE)
	var turn := Basis(Vector3.UP, 0.5 + PI)
	var cut: Array = []
	var tall: Array[float] = [4.2, 2.1, 3.6, 1.2, 4.4, 2.6]
	for i in 6:
		var a := TAU * i / 6.0
		var at := turn * Vector3(cos(a) * 4.5, 0, sin(a) * 4.5)
		cut.append([Kit.tube(0.42, 0.5, tall[i], 8), Transform3D(turn * Basis(Vector3.BACK, (i % 2) * 0.06), at + Vector3(0, tall[i] / 2 - 0.2, 0))])
		Kit.block(self, Vector3(0.95, tall[i], 0.95), here + at + Vector3(0, tall[i] / 2, 0))
	for box: Array in [[Vector3(7.4, 0.5, 0.9), Vector3(0, 4.5, -2.25), 0.08], [Vector3(1.6, 1.0, 1.0), Vector3(0, 0.4, 0), 0.0], [Vector3(2.2, 0.2, 1.4), Vector3(0, 0.95, 0), 0.0]]:
		cut.append([Kit.box(box[0]), Transform3D(turn * Basis(Vector3.BACK, box[2]), turn * box[1])])
	_put(cut, here, Kit.STONE)
	Kit.block(self, Vector3(2.2, 1.1, 1.4), here + Vector3(0, 0.55, 0), 0.5)
	var candle := here + turn * Vector3(0.5, 1.15, 0)
	Kit.put(self, Kit.tube(0.12, 0.12, 0.25, 8), candle, Kit.BONE)
	Kit.put(self, Kit.tube(0.0, 0.05, 0.16, 5), candle + Vector3(0, 0.2, 0), Color("ffc070"), Vector3.ZERO, 5.0)
	_light(candle + Vector3(0, 0.4, 0), Color("ffc070"), 1.6, 8.0)
	var ring: Array = []
	for i in 8:
		var a := TAU * i / 8.0
		var foot := ground(SHRINE + Vector2(cos(a), sin(a)) * 9.5)
		var high := 1.2 if i % 2 == 0 else 2.2
		var lean := Basis.from_euler(Vector3(0.05 * sin(i * 2.0), a + (i % 3) * 0.4, 0.05 * cos(i * 3.0)))
		ring.append(Transform3D(lean.scaled_local(Vector3(1.3, high * 1.4, 1.5)), foot - here + Vector3(0, -0.4 * high, 0)))
		Kit.block(self, Vector3(0.9, high, 0.8), foot + Vector3(0, high / 2, 0))
	_many("stone", here, ring)


func _camp() -> void:
	var here := ground(CAMP)
	var wood: Array = []
	var deck: Array = []
	var roof: Array = []
	var hides: Array = []
	for h: Vector3 in [Vector3(-5, 4, 0.4), Vector3(5, 5, -0.6), Vector3(0, -6, 1.6)]:
		var foot := ground(CAMP + Vector2(h.x, h.y))
		var at := Transform3D(Basis(Vector3.UP, h.z + PI), foot - here)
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
	_many("hide", here, hides)
	_many("fire", here, [Transform3D(Basis(Vector3.UP, 0.5), Vector3.ZERO)])
	Kit.block(self, Vector3(1.5, 0.6, 1.5), here + Vector3(0, 0.3, 0))
	var flames: Array = []
	for i in 5:
		var tall := 0.62 - 0.09 * i
		flames.append([Kit.tube(0.0, 0.15 - 0.015 * i, tall, 5), Transform3D(Basis(Vector3.BACK, 0.12 * (i - 2)), Vector3(0.17 * cos(i * 2.4), 0.16 + tall / 2, 0.17 * sin(i * 2.4)))])
	_put(flames, here, Color("ff6a2a"), 3.5)
	_light(here + Vector3(0, 1.4, 0), Color("ff9d4a"), 3.0, 13.0)


func _light(at: Vector3, color: Color, energy: float, reach: float) -> void:
	var l := OmniLight3D.new()
	l.position = at
	l.light_color = color
	l.light_energy = energy
	l.omni_range = reach
	l.distance_fade_enabled = true
	l.distance_fade_begin = 50.0
	add_child(l)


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
