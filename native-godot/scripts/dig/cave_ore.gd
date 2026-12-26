class_name CaveOre
extends Node
## The ore that stands in the land's caves: the web game's own deposits (data/caves.ts caveSeams), in their places of the
## plan. They are worked, paid and grow back as the ones on the grass are (OreSeam).

const SEEN := 45.0
const ROOM := 1.35 ## ORE_ROCK
const WALKER := 0.42

static var _spots: Dictionary[int, Array] = {} ## by the cave as it lies in this land

var site: DigLand
var _mine: Array[OreSeam] = []
var _low: Array[OreSeam] = [] ## whose floor has still to be looked for


func _ready() -> void:
	site.land.replaced.connect(_furnish)
	site.dug.connect(func(_r: Dictionary, where: Vector3) -> void:
		for s in _mine:
			if not _low.has(s) and where.distance_to(s.global_position) < 4.0:
				_low.append(s))
	_furnish()


func _furnish() -> void:
	for s in _mine:
		site.seams.erase(s)
		s.free()
	_mine.clear()
	_low.clear()
	_spots.clear()
	for l: CaveNet.Live in site.land.of_land().rock().net.live:
		for one: Dictionary in spots(l):
			var s := OreSeam.make(one.row)
			s.position = one.at
			for n: GeometryInstance3D in s.find_children("*", "GeometryInstance3D", true, false):
				n.visibility_range_end = SEEN
			_mine.append(s)
			_low.append(s)
			site.seams.append(s)
			site.land.add_child(s)


## It stands on what floor there is, once the rock is there.
func _physics_process(_dt: float) -> void:
	for s in _low:
		var at := s.position + Vector3(0, 1.0, 0)
		if site.land.field.chunks.has(DeepRock.chunk_of(Vector3i((at / DeepRock.CELL).floor()))) and site.land.ready_at(at):
			var y := site.land.of_land().floor_at(at)
			if is_finite(y):
				s.position.y = y
			_low.erase(s)
			return # one a step


## {row, at} of each deposit of a cave. The rooms' walls are not quite the web's and one more way comes in, so a deposit that
## would stand in a wall, in a way or on another thing goes along the wall to the nearest free place.
static func spots(l: CaveNet.Live) -> Array:
	var key := l.get_instance_id()
	if _spots.has(key):
		return _spots[key]
	var out := []
	for row: Dictionary in GameData.rows("seams"):
		if row.zone != l.id:
			continue
		var p := l.place(row.x, row.z)
		var r := l.room_at(Vector3(p.x, 0, p.y))
		var from := p - Vector2(r.at.x, r.at.z)
		for k in 48:
			var a := from.angle() + (k + 1) / 2 * (0.13 if k % 2 else -0.13)
			var far := minf(from.length(), r.wide(a) - ROOM * 0.75)
			var at := r.at + Vector3(cos(a), 0, sin(a)) * far
			if _free(l, at, out):
				out.append({"row": row, "at": at})
				break
	_spots[key] = out
	return out


static func _free(l: CaveNet.Live, at: Vector3, others: Array) -> bool:
	for w in l.ways:
		for k in range(1, w.size()):
			var near := Geometry3D.get_closest_point_to_segment(at, w[k - 1], w[k])
			if absf(near.y - at.y) < 3.0 and Vector2(near.x - at.x, near.z - at.z).length() < ROOM + WALKER + 0.25:
				return false
	for r in l.rooms: # nor before falling water
		if r.role == "falls" and CaveWater.foot(r, l.rooms[0].at).distance_to(at) < ROOM + 2.4:
			return false
	return not (l.finds.any(func(f: Dictionary) -> bool: return f.at.distance_to(at) < ROOM + 1.4) \
			or l.spawns.any(func(s: Dictionary) -> bool: return s.at.distance_to(at) < ROOM + 0.9) \
			or others.any(func(o: Dictionary) -> bool: return o.at.distance_to(at) < 2.0 * (ROOM + WALKER) + 0.4))
