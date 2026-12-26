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
## Where the bosses who do not wait in the ring are, by id.
var places: Dictionary[String, Vector3] = {}
## The ruined shrine in the Giant Forest, where Bram waits.
var glade: Vector3
var digging: Vector3
var lid: Vector3
var lookout: Vector3
var board: Vector3
var tanic: Vector3 ## where he is just now: Story walks him
var well: Vector3
var forge: Vector3
var grass: Grass
var nodes: Array[GatherNode] = []
var foe_spots: Array[Vector3] = []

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
	for item: String in ["mat_flint", "mat_wood", "mat_fibre", "mat_copper"]:
		for row: Dictionary in GameData.rows("gather_nodes"):
			if row.zone == "over" and row.item == item and Vector2(row.x, row.z).length() < HALF:
				nodes.append(GatherNode.make(row))
	for p: Vector2 in [Vector2(-18, 46), Vector2(-14, 52), Vector2(24, 48)]:
		foe_spots.append(GameData.from_web(p.x, p.y))


func _ready() -> void:
	site = DigLand.new()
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
	_ring()
	wilds = TerrainStream.new()
	add_child(wilds)
	glade = Vector3(WildsShape.GLADE.x, 0, WildsShape.GLADE.y)
	glade.y = wilds.shape.height(glade.x, glade.z)
	places["bram"] = glade
	_lookout()
	_grow(hill, half)
	Still.join(self)


func _process(_dt: float) -> void:
	var eye := get_viewport().get_camera_3d()
	if eye:
		Stand.look_round(eye.global_position)
	grass.hero = wilds.focus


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
		Look.put(self, Kit.box(size), Transform3D(Basis(), at), Look.land())
	for s: float in [-1.0, 1.0]:
		# the village floor runs on into the hills; the walk ends far out in them
		var end := WildsShape.LIMIT
		Kit.block(self, Vector3(1, 200, end * 2), Vector3(s * end, 60, 0))
		Kit.block(self, Vector3(end * 2, 200, 1), Vector3(0, 60, s * end))


func _village() -> void:
	add_child(VillageLook.new())
	for h: Array in HOUSES:
		Kit.block(self, Vector3(h[2], EAVES, h[3]), GameData.from_web(h[0], h[1]) + Vector3(0, EAVES / 2, 0), float(h[4]) + PI)
	Kit.block(self, Vector3(2, 1.2, 2), well + Vector3(0, 0.6, 0))
	Kit.block(self, Vector3(1.6, 1.4, 2.2), forge + Vector3(0, 0.7, 0))
	# palisade, open where the roads pass
	for i in range(0, 210, 3):
		var a := TAU * i / 210.0
		if [0.0, PI, -PI / 2].any(func(g: float) -> bool: return absf(angle_difference(a, g)) < 0.12):
			continue
		Kit.block(self, Vector3(3.0, 3, 0.5), Vector3(sin(a) * 30.0, 1.5, cos(a) * 30.0), a)


## Something solid of this file's own stands at a place on the map, so nothing else need block it.
static func blocked(at: Vector2) -> bool:
	for h: Array in HOUSES:
		var home := GameData.from_web(h[0], h[1])
		var q := Basis(Vector3.UP, float(h[4]) + PI).inverse() * Vector3(at.x - home.x, 0, at.y - home.z)
		if absf(q.x) < float(h[2]) / 2 + 0.3 and absf(q.z) < float(h[3]) / 2 + 0.3:
			return true
	for c: Vector3 in [Vector3(WELL_AT.x, WELL_AT.y, 1.6), Vector3(FORGE_AT.x, FORGE_AT.y, 0.7), Vector3(BOARD_AT.x, BOARD_AT.y, 1.4)]:
		if at.distance_to(-Vector2(c.x, c.y)) < c.z:
			return true
	return false


## The noticeboard.
func _board() -> void:
	Kit.block(self, Vector3(2.1, 2.4, 0.3), board + Vector3(0, 1.2, 0), BOARD_TURN)


## The wood round the village, every tree and bush where the browser game has it, but where this floor needs the room: the
## copper hill, Cookie's ring, and wherever somebody digs, fights, gathers or is sent.
func _forest(hill: Vector3, half: Vector2) -> void:
	var pit := Rect2(hill.x - half.x, hill.z - half.y, half.x * 2, half.y * 2).grow(3.5)
	var room: Array = [[ring, 15.0], [digging, 5.0], [lid, 3.5]] # a place, and how far round it
	room.append_array(foe_spots.map(func(f: Vector3) -> Array: return [f, 5.0]))
	room.append_array(nodes.map(func(n: GatherNode) -> Array: return [n.position, 4.0]))
	room.append_array(QuestPlaces.CLEAR.map(func(c: Vector3) -> Array: return [GameData.from_web(c.x, c.y), c.z + 1.0]))
	OreSeam.know()
	var free := func(at: Vector3) -> bool:
		var p := Vector2(at.x, at.z)
		if OreSeam.near(at, 3.5) or Rect2(4, -55, 24, 24).has_point(-p): # the homestead's ground is open (homestead.ts PLOT)
			return false
		return not pit.has_point(p) and not room.any(func(r: Array) -> bool: return p.distance_to(Vector2(r[0].x, r[0].z)) < r[1])
	var flat := func(_x: float, _z: float) -> float: return 0.0
	for t in Woods.lay(self, Rect2(-HALF, -HALF, HALF * 2, HALF * 2), flat, free):
		Kit.block(self, Vector3(t.w * 2, 5, t.w * 2), Vector3(t.x, t.y + 2.5, t.z))


## The grass, once everything that stands on the ground is known.
func _grow(hill: Vector3, half: Vector2) -> void:
	grass = Grass.new()
	grass.shape = wilds.shape
	grass.hole = Rect2(hill.x - half.x, hill.z - half.y, half.x * 2, half.y * 2)
	for n in nodes:
		grass.clear.append(Vector3(n.position.x, n.position.z, 0.7))
	for q: Vector3 in [digging, lid]:
		grass.clear.append(Vector3(q.x, q.z, 1.2))
	for q in OreSeam.places():
		grass.clear.append(Vector3(q.x, q.z, 1.2))
	add_child(grass)


func _ring() -> void:
	Look.land().set_shader_parameter("ring", Vector3(ring.x, ring.z, 11.0))
	var stones: Array[Transform3D] = []
	for i in 12:
		var a := TAU * i / 12.0
		var at := ring + Vector3(sin(a), 0, cos(a)) * 12.0
		# the forest's own boulder stood on end, a third of it in the ground, no two turned or tilted alike
		var stood := Basis.from_euler(Vector3(PI / 2 + 0.09 * sin(i * 2.3), a + 0.35 * sin(i * 1.7), 0.08 * cos(i * 3.1)))
		stones.append(Transform3D(stood.scaled_local(Vector3(0.62, 0.75, 1.4 + (i % 3) * 0.35)), at + Vector3(0, 0.75 + (i % 3) * 0.2, 0)))
		if i % 3 == 1:
			Kit.lamp(self, ring + Vector3(sin(a), 0, cos(a)) * 10.8, 2.6, 9.0, 0.0, &"lamps")
	add_child(Look.many(Look.mesh("floor", "boulder_4_1"), stones, Look.grown()))


## A lit cairn in the hills past Cookie's ring, to be seen from the wood's edge and walked to.
func _lookout() -> void:
	lookout = GameData.from_web(LOOKOUT_AT.x, LOOKOUT_AT.y)
	lookout.y = wilds.shape.height(lookout.x, lookout.z)
	var stones: Array[Transform3D] = []
	for i in 7: # a wide foot of three, and four upon each other
		var turn := Basis(Vector3.UP, i * 2.4)
		var size := 1.0 if i < 3 else 1.12 - (i - 3) * 0.2
		var at := Vector3(sin(i * TAU / 3.0), 0.05, cos(i * TAU / 3.0)) * Vector3(0.75, 1, 0.75) if i < 3 else Vector3(0.06 * sin(i * 2.0), 0.55 + (i - 3) * 0.66 - (i - 3) * (i - 3) * 0.045, 0.06 * cos(i * 2.0))
		stones.append(Transform3D(turn.scaled(Vector3(size, size * (1.0 if i < 3 else 0.95), size)), lookout + at))
	add_child(Look.many(Look.mesh("floor", "boulder_4_1"), stones, Look.grown()))
	Kit.block(self, Vector3(2, 3, 2), lookout + Vector3(0, 1.5, 0))
	Kit.lamp(self, lookout + Vector3(1.8, 0, 0), 4.0, 16.0, 0.0, &"lamps")


static func figure(parent: Node3D, at: Vector3, cloth: Color, turn := 0.0) -> Node3D:
	var n := Node3D.new()
	n.position = at
	n.rotation.y = turn
	parent.add_child(n)
	Kit.put(n, Kit.tube(0.2, 0.42, 1.35, 9), Vector3(0, 0.68, 0), cloth)
	Kit.put(n, Kit.ball(0.17), Vector3(0, 1.52, 0), Color("c99a78"))
	Kit.put(n, Kit.tube(0.04, 0.25, 0.42, 8), Vector3(0, 1.66, 0.03), cloth.darkened(0.25))
	return n
