class_name Hearthfen
extends Node3D
## Hearthfen, laid out on the shipping village's own coordinates (web/src/game/world/overworld.ts), with the start of the
## Giant Forest, a diggable copper hill where the quarry road leaves, and Cookie's ring at the wood's edge. What can be
## walked into is built here; how it looks comes from scripts/look/.

const DIG_AT := Vector2(46, 0)
const RING_AT := Vector2(5, 62)
const LOOKOUT_AT := Vector2(12, 150)
## Beside the road, its face to whoever walks up from the south (web/src/game/world/noticeboard-sight.ts).
const BOARD_AT := Vector2(-2.1, -15.3)
const BOARD_TURN := -0.5
const HALF := WildsShape.INNER
const FLOOR_DEEP := 12.0
## x, z, width, depth, turn on the browser game's map.
const HOUSES := [
	[-12, -13, 6.2, 4.6, PI / 2 + 0.25], [-11.5, 10, 7, 5, PI / 2 - 0.08], [-18.5, -1, 5.4, 4.4, PI / 2 + 0.15],
	[-19, 16.5, 6, 4.6, PI / 2 + 0.55], [14.5, -7, 6, 4.8, -PI / 2 - 0.12], [20.5, 7.5, 5.2, 4.4, -PI / 2 + 0.3],
	[12, 19.5, 5.6, 4.4, PI + 0.2], [-8.5, 23, 4.2, 3.8, PI - 0.4],
]
const EAVES := 3.7
const WELL_AT := Vector2(-3.6, -6)
## The hearth, against the back wall of the smithy.
const FORGE_AT := Vector2(11.9, 5.6)

var site: DigSite
var wilds: TerrainStream
var bell: Vector3
var wife: Vector3
var spawn: Vector3
var ring: Vector3
var digging: Vector3
var lid: Vector3
var lookout: Vector3
var board: Vector3
var tanic: Vector3
var well: Vector3
var forge: Vector3
var grass: Grass
var nodes: Array[GatherNode] = []
var foe_spots: Array[Vector3] = []

var _plan := FloorPlan.new()


func _init() -> void:
	name = "Hearthfen"
	bell = GameData.from_web(-4.5, 3)
	wife = GameData.from_web(GameData.story.wifeAt.x, GameData.story.wifeAt.z)
	spawn = GameData.from_web(1.5, -22)
	ring = GameData.from_web(RING_AT.x, RING_AT.y)
	digging = GameData.from_web(GameData.story.digging.x, GameData.story.digging.z)
	lid = GameData.from_web(GameData.story.lid.x, GameData.story.lid.z)
	board = GameData.from_web(BOARD_AT.x, BOARD_AT.y)
	well = GameData.from_web(WELL_AT.x, WELL_AT.y)
	forge = GameData.from_web(FORGE_AT.x, FORGE_AT.y)
	var stop: Dictionary = GameData.npc("tanic").stops[0]
	tanic = GameData.from_web(stop.x, stop.z)
	for item: String in ["mat_flint", "mat_wood", "mat_fibre"]:
		for row: Dictionary in GameData.rows("gather_nodes"):
			if row.zone == "over" and row.item == item and Vector2(row.x, row.z).length() < HALF:
				nodes.append(GatherNode.make(row))
	for p: Vector2 in [Vector2(-18, 46), Vector2(-14, 52), Vector2(24, 48)]:
		foe_spots.append(GameData.from_web(p.x, p.y))


func _ready() -> void:
	site = DigSite.new()
	var hill := GameData.from_web(DIG_AT.x, DIG_AT.y)
	var half := site.half_width()
	site.position += hill - Vector3(half.x, 0, half.y)
	add_child(site)
	_floor(hill, half - Vector2.ONE * 0.5)
	add_child(PaintedDusk.new())
	_village()
	_board()
	for n in nodes:
		add_child(n)
	_forest(hill, half)
	_undergrowth(hill, half)
	_ring()
	wilds = TerrainStream.new()
	add_child(wilds)
	_lookout()
	_grow(hill, half)
	Still.join(self)


func _process(_dt: float) -> void:
	var eye := get_viewport().get_camera_3d()
	if eye:
		Stand.look_round(eye.global_position)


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
		Kit.block(self, size, at)
		Look.put(self, Kit.box(size), Transform3D(Basis(), at), Look.material("village_ground", Look.GROUND))
	for s: float in [-1.0, 1.0]:
		# the village floor runs on into the hills; the walk ends far out in them
		var end := WildsShape.LIMIT
		Kit.block(self, Vector3(1, 200, end * 2), Vector3(s * end, 60, 0))
		Kit.block(self, Vector3(end * 2, 200, 1), Vector3(0, 60, s * end))


func _village() -> void:
	add_child(VillageLook.new())
	for h: Array in HOUSES:
		Kit.block(self, Vector3(h[2], EAVES, h[3]), GameData.from_web(h[0], h[1]) + Vector3(0, EAVES / 2, 0), float(h[4]) + PI)
	Kit.block(self, Vector3(2.6, 3.6, 0.4), bell + Vector3(0, 1.8, 0))
	Kit.block(self, Vector3(2, 1.2, 2), well + Vector3(0, 0.6, 0))
	Kit.block(self, Vector3(1.6, 1.4, 2.2), forge + Vector3(0, 0.7, 0))
	# the miner's wife, behind a table laid for two
	Kit.put(self, Kit.box(Vector3(1.0, 0.1, 1.7)), wife + Vector3(-1.1, 0.8, 0), Kit.TIMBER)
	for s: float in [-0.4, 0.4]:
		Kit.put(self, Kit.tube(0.16, 0.09, 0.1), wife + Vector3(-1.1, 0.9, s), Kit.COPPER)
	figure(self, wife, Color("6b4a5e"), PI / 2)
	# palisade, open where the roads pass
	for i in range(0, 210, 3):
		var a := TAU * i / 210.0
		if [0.0, PI, -PI / 2, PI / 2].any(func(g: float) -> bool: return absf(angle_difference(a, g)) < 0.12):
			continue
		Kit.block(self, Vector3(3.0, 3, 0.5), Vector3(sin(a) * 30.0, 1.5, cos(a) * 30.0), a)
	# The Second Bell's old digging, and the lid caught in the wheel ruts
	Kit.put(self, Kit.box(Vector3(2.6, 0.5, 1.6)), digging + Vector3(0, 0.2, 0.9), Color("6d5a49"), Vector3(0.3, 0.4, 0))
	for s: float in [-0.25, 0.25]:
		Kit.put(self, Kit.tube(0.09, 0.07, 0.16), digging + Vector3(s, 0.1, -0.3), Kit.BONE)
	Kit.put(self, Kit.tube(0.22, 0.22, 0.04), lid + Vector3(0, 0.08, 0), Kit.GOLD, Vector3(0.3, 0, 0.2), 0.5)


## Something solid of this file's own stands at a place on the map, so nothing else need block it.
static func blocked(at: Vector2) -> bool:
	for h: Array in HOUSES:
		var home := GameData.from_web(h[0], h[1])
		var q := Basis(Vector3.UP, float(h[4]) + PI).inverse() * Vector3(at.x - home.x, 0, at.y - home.z)
		if absf(q.x) < float(h[2]) / 2 + 0.3 and absf(q.z) < float(h[3]) / 2 + 0.3:
			return true
	for c: Vector3 in [Vector3(-4.5, 3, 1.5), Vector3(WELL_AT.x, WELL_AT.y, 1.6), Vector3(FORGE_AT.x, FORGE_AT.y, 0.7), Vector3(BOARD_AT.x, BOARD_AT.y, 1.4)]:
		if at.distance_to(-Vector2(c.x, c.y)) < c.z:
			return true
	return false


## The noticeboard, and Tanic at the mouth of Workshop lane.
func _board() -> void:
	Kit.block(self, Vector3(2.1, 2.4, 0.3), board + Vector3(0, 1.2, 0), BOARD_TURN)
	var look: Dictionary = GameData.npc("tanic").look
	var man := figure(self, tanic, Color.hex((int(look.coat) << 8) | 0xff).lightened(0.12), PI + float(GameData.npc("tanic").stops[0].face))
	man.scale = Vector3.ONE * 1.12
	Kit.put(man, Kit.tube(0.3, 0.33, 0.1, 9), Vector3(0, 0.88, 0), Kit.COPPER)
	Kit.block(self, Vector3(0.7, 1.9, 0.7), tanic + Vector3(0, 0.95, 0))


func _forest(hill: Vector3, half: Vector2) -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 1234
	# whole trees, by square of the ground: what is behind the camera or out of the sun's reach is not drawn
	var squares: Dictionary[Vector2i, Array] = {}
	for i in 520:
		var p := Vector3(r.randf_range(-HALF + 3, HALF - 3), 0, r.randf_range(-HALF + 3, HALF - 3))
		var web := Vector2(-p.x, -p.z)
		if web.length() < 35.0 or web.distance_to(RING_AT) < 15.0 or (absf(web.x - 1.0) < 5.0 and web.y > 0.0):
			continue
		if absf(p.x - hill.x) < half.x + 3.0 and absf(p.z - hill.z) < half.y + 3.0:
			continue
		if p.distance_to(digging) < 5.0 or p.distance_to(lid) < 4.0 or foe_spots.any(func(f: Vector3) -> bool: return f.distance_to(p) < 5.0):
			continue
		var s := r.randf_range(0.8, 1.5)
		var turn := Basis(Vector3.UP, r.randf() * TAU).scaled(Vector3.ONE * s)
		# after the dice, so the rest of the forest stands where it always has
		if nodes.any(func(n: GatherNode) -> bool: return n.position.distance_to(p) < 3.5) or QuestPlaces.CLEAR.any(func(c: Vector3) -> bool: return web.distance_to(Vector2(c.x, c.y)) < c.z):
			continue
		var k := Still.square(p)
		if not squares.has(k):
			squares[k] = []
		squares[k].append(Transform3D(turn, p))
		_plan.tree(p)
		Kit.block(self, Vector3(0.7 * s, 5, 0.7 * s), p + Vector3(0, 2.5, 0))
	for k in squares:
		var at: Array[Transform3D] = []
		at.assign(squares[k])
		add_child(Woods.stand(k, at))


## Bushes, ferns, stones and flowers where nobody has a way to walk.
func _undergrowth(hill: Vector3, half: Vector2) -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 4321
	var squares: Dictionary[Vector2i, Array] = {}
	for i in 900:
		var p := Vector3(r.randf_range(-HALF + 2, HALF - 2), 0, r.randf_range(-HALF + 2, HALF - 2))
		var turn := Basis(Vector3.UP, r.randf() * TAU).scaled(Vector3.ONE * r.randf_range(0.75, 1.2))
		var web := Vector2(-p.x, -p.z)
		if web.length() < 33.5 or web.distance_to(RING_AT) < 14.5 or absf(web.x - 1.0) < 4.6 or absf(web.y) < 4.0 and absf(web.x) < 60.0:
			continue
		if absf(p.x - hill.x) < half.x + 3.5 and absf(p.z - hill.z) < half.y + 3.5:
			continue
		if [digging, lid].any(func(q: Vector3) -> bool: return q.distance_to(p) < 5.0) or foe_spots.any(func(q: Vector3) -> bool: return q.distance_to(p) < 3.5):
			continue
		if nodes.any(func(n: GatherNode) -> bool: return n.position.distance_to(p) < 4.0) or QuestPlaces.CLEAR.any(func(c: Vector3) -> bool: return web.distance_to(Vector2(c.x, c.y)) < c.z + 1.0):
			continue
		var k := Still.square(p)
		if not squares.has(k):
			squares[k] = []
		squares[k].append(Transform3D(turn, p))
	for k in squares:
		var at: Array[Transform3D] = []
		at.assign(squares[k])
		add_child(Woods.beds(k, at, true))


## The floor's picture and the grass, once everything that stands on them is known.
func _grow(hill: Vector3, half: Vector2) -> void:
	_plan.material()
	grass = Grass.new()
	grass.plan = _plan
	grass.shape = wilds.shape
	grass.hole = Rect2(hill.x - half.x, hill.z - half.y, half.x * 2, half.y * 2)
	for n in nodes:
		grass.clear.append(Vector3(n.position.x, n.position.z, 0.7))
	for q: Vector3 in [digging, lid]:
		grass.clear.append(Vector3(q.x, q.z, 1.2))
	add_child(grass)


func _ring() -> void:
	_plan.worn(ring, 11.0)
	for i in 12:
		var a := TAU * i / 12.0
		var at := ring + Vector3(sin(a), 0, cos(a)) * 12.0
		Kit.put(self, Kit.box(Vector3(1.0, 1.6 + (i % 3) * 0.5, 0.7)), at + Vector3(0, 0.8, 0), Kit.STONE, Vector3(0.08, a, 0.05))
		if i % 3 == 1:
			Kit.lamp(self, ring + Vector3(sin(a), 0, cos(a)) * 10.8, 2.6)


## A lit cairn in the hills past Cookie's ring, to be seen from the wood's edge and walked to.
func _lookout() -> void:
	lookout = GameData.from_web(LOOKOUT_AT.x, LOOKOUT_AT.y)
	lookout.y = wilds.shape.height(lookout.x, lookout.z)
	for i in 4:
		Kit.put(self, Kit.box(Vector3(2.2 - i * 0.45, 0.7, 2.0 - i * 0.4)), lookout + Vector3(0, 0.25 + i * 0.65, 0), Kit.STONE, Vector3(0, i * 0.5, 0))
	Kit.block(self, Vector3(2, 3, 2), lookout + Vector3(0, 1.5, 0))
	Kit.lamp(self, lookout + Vector3(1.8, 0, 0), 4.0, 16.0)


static func figure(parent: Node3D, at: Vector3, cloth: Color, turn := 0.0) -> Node3D:
	var n := Node3D.new()
	n.position = at
	n.rotation.y = turn
	parent.add_child(n)
	Kit.put(n, Kit.tube(0.2, 0.42, 1.35, 9), Vector3(0, 0.68, 0), cloth)
	Kit.put(n, Kit.ball(0.17), Vector3(0, 1.52, 0), Color("c99a78"))
	Kit.put(n, Kit.tube(0.04, 0.25, 0.42, 8), Vector3(0, 1.66, 0.03), cloth.darkened(0.25))
	return n
