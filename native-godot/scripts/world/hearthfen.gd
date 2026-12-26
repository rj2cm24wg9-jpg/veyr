class_name Hearthfen
extends Node3D
## Hearthfen in greybox, laid out on the shipping village's own coordinates (web/src/game/world/overworld.ts), in the live
## game's own land: the Giant Forest, the creek and the river, the Broken Kingsbridge, the Green Gate and Cookie's hill.
## A copper hill to dig stands on the live game's digging ground, west of the village, and Cookie's ring by the forest road.

const DIG_AT := WildsShape.HILL_AT
const RING_AT := WildsShape.RING_AT
## Beside the road, its face to whoever walks up from the south (web/src/game/world/noticeboard-sight.ts).
const BOARD_AT := Vector2(-2.1, -15.3)
const BOARD_TURN := -0.5

var site: DigSite
## Give it another before it enters the tree, and the land is drawn by that one.
var wilds: TerrainStream:
	set(to):
		if wilds:
			wilds.free()
		wilds = to
## Where one can walk, in this world's x and z.
var bounds := WildsShape.BOUNDS.grow(-LandMarks.EDGE)
var bell: Vector3
var wife: Vector3
var spawn: Vector3
var ring: Vector3
var digging: Vector3
var lid: Vector3
var board: Vector3
var tanic: Vector3
var nodes: Array[GatherNode] = []
var foe_spots: Array[Vector3] = []


func _init() -> void:
	name = "Hearthfen"
	bell = GameData.from_web(-4.5, 3)
	wife = GameData.from_web(GameData.story.wifeAt.x, GameData.story.wifeAt.z)
	spawn = GameData.from_web(1.5, -22)
	wilds = TerrainStream.new()
	ring = ground(RING_AT)
	digging = GameData.from_web(GameData.story.digging.x, GameData.story.digging.z)
	lid = GameData.from_web(GameData.story.lid.x, GameData.story.lid.z)
	board = GameData.from_web(BOARD_AT.x, BOARD_AT.y)
	var stop: Dictionary = GameData.npc("tanic").stops[0]
	tanic = GameData.from_web(stop.x, stop.z)
	for item: String in ["mat_flint", "mat_wood", "mat_fibre"]:
		for row: Dictionary in GameData.rows("gather_nodes"):
			if row.zone == "over" and row.item == item:
				nodes.append(GatherNode.make(row))
				nodes[-1].position = ground(Vector2(row.x, row.z))
	# w2, w3 and w4 of the live game; w1 waits, for Cookie's ring is on its ground
	for row: Dictionary in GameData.rows("mob_spawns"):
		if row.zone == "over" and row.key in ["w2", "w3", "w4"]:
			foe_spots.append(ground(Vector2(row.x, row.z)))


## A place of the live map, on the ground there.
func ground(web: Vector2) -> Vector3:
	var at := GameData.from_web(web.x, web.y)
	at.y = wilds.shape.height(at.x, at.z)
	return at


func height_at(x: float, z: float) -> float:
	return wilds.shape.height(x, z)


## 0 to 1; over 0.3 it slows a step. The ford's stones carry one over it.
func water_at(x: float, z: float) -> float:
	return minf(0.25 if _on_ford(x, z) else 1.0, wilds.shape.water(x, z))


## What a step sounds of, as in the live game.
func surface_at(x: float, z: float) -> StringName:
	if GameData.table("over_land").decks.any(func(k: Array) -> bool: return -x >= k[0] and -x <= k[1] and -z >= k[2] and -z <= k[3]):
		return &"wood"
	if _on_ford(x, z):
		return &"stone"
	return &"dirt" if wilds.shape.path(x, z) > 0.3 else &"grass"


static func _on_ford(x: float, z: float) -> bool:
	return GameData.table("over_land").ford.any(func(s: Array) -> bool: return Vector2(-x - s[0], -z - s[1]).length() < s[2])


func _ready() -> void:
	site = DigSite.new()
	var hill := GameData.from_web(DIG_AT.x, DIG_AT.y)
	var half := site.half_width()
	site.position += hill - Vector3(half.x, 0, half.y)
	add_child(site)
	var dusk := PaintedDusk.new()
	add_child(dusk)
	_village()
	_board()
	for n in nodes:
		add_child(n)
	_ring()
	wilds.stays.assign(foe_spots + [ring])
	add_child(wilds)
	var marks := LandMarks.make(wilds.shape)
	marks.water.set_shader_parameter("to_sun", (dusk.get_node("Sun") as Node3D).basis.z)
	add_child(marks)
	Still.join(self)


func _village() -> void:
	# x, z, width, depth, turn, thatch
	for h: Array in [
		[-12, -13, 6.2, 4.6, PI / 2 + 0.25, true], [-11.5, 10, 7, 5, PI / 2 - 0.08, false], [-18.5, -1, 5.4, 4.4, PI / 2 + 0.15, true],
		[-19, 16.5, 6, 4.6, PI / 2 + 0.55, true], [14.5, -7, 6, 4.8, -PI / 2 - 0.12, false], [20.5, 7.5, 5.2, 4.4, -PI / 2 + 0.3, true],
		[12, 19.5, 5.6, 4.4, PI + 0.2, true], [-8.5, 23, 4.2, 3.8, PI - 0.4, false],
	]:
		Kit.house(self, GameData.from_web(h[0], h[1]), Vector2(h[2], h[3]), h[4] + PI, h[5])
	# the bell with no rope
	for s: float in [-1.1, 1.1]:
		Kit.put(self, Kit.box(Vector3(0.28, 3.6, 0.28)), bell + Vector3(s, 1.8, 0), Kit.TIMBER)
	Kit.put(self, Kit.box(Vector3(2.9, 0.28, 0.34)), bell + Vector3(0, 3.6, 0), Kit.TIMBER)
	Kit.put(self, Kit.tube(0.22, 0.55, 0.85), bell + Vector3(0, 2.95, 0), Kit.GOLD)
	Kit.block(self, Vector3(2.6, 3.6, 0.4), bell + Vector3(0, 1.8, 0))
	# the well, the forge and the stall
	var well := GameData.from_web(-3.6, -6)
	Kit.put(self, Kit.tube(1.0, 1.1, 0.9, 12), well + Vector3(0, 0.45, 0), Kit.STONE)
	Kit.put(self, Kit.tube(0.05, 1.5, 0.9, 4), well + Vector3(0, 2.7, 0), Kit.SOOT)
	for s: float in [-0.95, 0.95]:
		Kit.put(self, Kit.box(Vector3(0.14, 2.0, 0.14)), well + Vector3(s, 1.4, 0), Kit.TIMBER)
	Kit.block(self, Vector3(2, 1.2, 2), well + Vector3(0, 0.6, 0))
	var forge := GameData.from_web(10.5, 7.5)
	Kit.put(self, Kit.box(Vector3(2.0, 1.1, 1.6)), forge + Vector3(0, 0.55, 0), Kit.STONE)
	Kit.put(self, Kit.box(Vector3(1.3, 0.12, 1.0)), forge + Vector3(0, 1.12, 0), Color("ff6a2a"), Vector3.ZERO, 5.0)
	Kit.put(self, Kit.box(Vector3(4.6, 0.2, 4.0)), forge + Vector3(0, 3.1, 0), Kit.SOOT, Vector3(0.12, 0, 0))
	Kit.block(self, Vector3(2, 1.2, 1.6), forge + Vector3(0, 0.6, 0))
	Kit.lamp(self, forge + Vector3(1.9, 0, 1.6), 3.0)
	# the miner's wife, behind a table laid for two
	Kit.put(self, Kit.box(Vector3(1.0, 0.1, 1.7)), wife + Vector3(-1.1, 0.8, 0), Kit.TIMBER)
	for s: float in [-0.4, 0.4]:
		Kit.put(self, Kit.tube(0.16, 0.09, 0.1), wife + Vector3(-1.1, 0.9, s), Kit.COPPER)
	_stand(Folk.make("edda", 1.68, "wife"), wife, PI / 2)
	for p: Vector2 in [Vector2(-7, -16), Vector2(4.5, 2.5), Vector2(-13, 4), Vector2(15, 1.8), Vector2(3.6, 27), Vector2(28, 2.4)]:
		Kit.lamp(self, GameData.from_web(p.x, p.y))
	# palisade, open where the roads pass
	var stake := Kit.tube(0.02, 0.2, 3.0, 5)
	var at: Array[Transform3D] = []
	for i in 210:
		var a := TAU * i / 210.0
		if [0.0, PI, -PI / 2].any(func(g: float) -> bool: return absf(angle_difference(a, g)) < 0.1):
			continue
		at.append(Transform3D(Basis(), Vector3(sin(a) * 30.0, 1.4 + 0.15 * sin(i * 2.7), cos(a) * 30.0)))
		if i % 3 == 0:
			Kit.block(self, Vector3(3.0, 3, 0.5), Vector3(sin(a) * 30.0, 1.5, cos(a) * 30.0), a)
	_many(stake, at, Kit.paint(Kit.TIMBER))
	# The Second Bell's old digging, and the lid caught in the wheel ruts
	Kit.put(self, Kit.box(Vector3(2.6, 0.5, 1.6)), digging + Vector3(0, 0.2, 0.9), Color("6d5a49"), Vector3(0.3, 0.4, 0))
	for s: float in [-0.25, 0.25]:
		Kit.put(self, Kit.tube(0.09, 0.07, 0.16), digging + Vector3(s, 0.1, -0.3), Kit.BONE)
	Kit.put(self, Kit.tube(0.22, 0.22, 0.04), lid + Vector3(0, 0.08, 0), Kit.GOLD, Vector3(0.3, 0, 0.2), 0.5)


## The noticeboard, and Tanic at the mouth of Workshop lane.
func _board() -> void:
	var n := Node3D.new()
	n.position = board
	n.rotation.y = BOARD_TURN
	Still.mark(n)
	add_child(n)
	var frame: Array = []
	for s: float in [-0.95, 0.95]:
		frame.append([Kit.box(Vector3(0.16, 2.3, 0.16)), Transform3D(Basis(), Vector3(s, 1.15, 0))])
	for y: float in [0.95, 1.27, 1.59, 1.91]:
		frame.append([Kit.box(Vector3(1.8, 0.29, 0.07)), Transform3D(Basis(), Vector3(0, y, 0))])
	Kit.put(n, Kit.merge(frame), Vector3.ZERO, Color("6e5240"))
	var roof: Array = []
	for s: float in [-1.0, 1.0]:
		roof.append([Kit.box(Vector3(2.4, 0.08, 0.5)), Transform3D(Basis(Vector3.RIGHT, s * 0.55), Vector3(0, 2.4, s * 0.2))])
	Kit.put(n, Kit.merge(roof), Vector3.ZERO, Kit.THATCH)
	var papers: Array = []
	for p: Array in [[-0.5, 1.5, 0.42, 0.56, 0.06], [0.08, 1.62, 0.36, 0.44, -0.05], [0.56, 1.42, 0.4, 0.5, 0.09], [0.02, 1.08, 0.5, 0.3, -0.03]]:
		papers.append([Kit.box(Vector3(p[2], p[3], 0.02)), Transform3D(Basis(Vector3.BACK, p[4]), Vector3(p[0], p[1], 0.05))])
	Kit.put(n, Kit.merge(papers), Vector3.ZERO, Kit.BONE, Vector3.ZERO, 0.35)
	Kit.block(n, Vector3(2.1, 2.4, 0.3), Vector3(0, 1.2, 0))
	Kit.lamp(self, GameData.from_web(BOARD_AT.x - 1.7, BOARD_AT.y + 0.4))
	_stand(Folk.make("tanic", GameData.table("npc_plans").tanic.height), tanic, float(GameData.npc("tanic").stops[0].face))
	Kit.block(self, Vector3(0.7, 1.9, 0.7), tanic + Vector3(0, 0.95, 0))


func _ring() -> void:
	Kit.put(self, Kit.tube(11.0, 11.0, 0.06, 40), ring + Vector3(0, 0.03, 0), Color("6a5a63"))
	for i in 12:
		var a := TAU * i / 12.0
		var at := ring + Vector3(sin(a), 0, cos(a)) * 12.0
		Kit.put(self, Kit.box(Vector3(1.0, 1.6 + (i % 3) * 0.5, 0.7)), at + Vector3(0, 0.8, 0), Kit.STONE, Vector3(0.08, a, 0.05))
		if i % 3 == 1:
			Kit.lamp(self, ring + Vector3(sin(a), 0, cos(a)) * 10.8, 2.6)


## Somebody who stays where they are.
func _stand(who: Folk, at: Vector3, turn: float) -> void:
	who.position = at
	who.rotation.y = turn
	add_child(who)


static func figure(parent: Node3D, at: Vector3, cloth: Color, turn := 0.0) -> Node3D:
	var n := Node3D.new()
	n.position = at
	n.rotation.y = turn
	parent.add_child(n)
	Kit.put(n, Kit.tube(0.2, 0.42, 1.35, 9), Vector3(0, 0.68, 0), cloth)
	Kit.put(n, Kit.ball(0.17), Vector3(0, 1.52, 0), Color("c99a78"))
	Kit.put(n, Kit.tube(0.04, 0.25, 0.42, 8), Vector3(0, 1.66, 0.03), cloth.darkened(0.25))
	return n


func _many(mesh: Mesh, at: Array[Transform3D], look: Material) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = at.size()
	for i in at.size():
		mm.set_instance_transform(i, at[i])
	var n := MultiMeshInstance3D.new()
	n.multimesh = mm
	n.material_override = look
	add_child(n)
