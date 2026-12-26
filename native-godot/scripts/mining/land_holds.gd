class_name LandHolds
extends RefCounted
## The ground nobody may break in the starter land, each piece with the words the web game has for it: the rule of its
## landRefusal() (data/godot/dig_holds.json says where) over the same tables. A piece is a round, a box or a strip, so many
## metres deep; under that everything may be dug. Made once, before anybody digs, so threads may ask it.

enum { ROUND, BOX, STRIP }

const COLUMN := 8.0
const ALL := 1000.0 ## all the way down

const LAND_ENDS := "The land ends here."
const GATE := "The wall goes down further than any pick. The Green Gate is the way through."
const CASTLE := "The castle stands on this ground."
const VILLAGE := "Hearthfen stands on this ground. Dig beyond its fence."
const PLOT := "This is your homestead. Build here from the build menu."
const WATER := "The water would come in."
const ROAD := "This road must be kept whole."
const BRIDGE := "The bridge stands on this ground."
const WALLS := "Walls stand on this ground."
const PLACE := "This place is not to be broken."
const NO_DEEPER := "The rock here goes no deeper."
const HOARD := "Somebody hid a box here."
const RUNES := "An old stone stands on this ground."
## How far from their middle the creek and the river are wet: where terrain.ts makes its waterAt() more than 0.1.
const CREEK_WIDE := 3.8
const RIVER_WIDE := 10.6
## How far round a road the web's land is levelled for it, and how much less at the two side paths.
const SHOULDER := 7.0
const SIDE_PATH := 0.6


class Hold:
	extends RefCounted
	var kind := ROUND
	var a := Vector2.ZERO ## the middle, or where a strip begins
	var b := Vector2.ZERO ## where it ends
	var r := 0.0
	var half := Vector2.ZERO ## a box's half width and half depth
	var turn := 0.0
	var deep := 0.0
	var why := ""

	func has(p: Vector2) -> bool:
		match kind:
			BOX:
				var d := p - a
				return absf(d.x * cos(turn) - d.y * sin(turn)) <= half.x and absf(d.x * sin(turn) + d.y * cos(turn)) <= half.y
			STRIP:
				return Geometry2D.get_closest_point_to_segment(p, a, b).distance_squared_to(p) < r * r
		return a.distance_squared_to(p) < r * r

	func box() -> Rect2:
		match kind:
			BOX:
				var out := Vector2(absf(cos(turn)) * half.x + absf(sin(turn)) * half.y, absf(sin(turn)) * half.x + absf(cos(turn)) * half.y)
				return Rect2(a - out, out * 2.0)
			STRIP:
				return Rect2(a.min(b), (a - b).abs()).grow(r)
		return Rect2(a, Vector2.ZERO).grow(r)


var stand := 4.0 ## how deep a small thing's ground is kept, and a tree's
var roots := "" ## the words for a tree
var _near: Dictionary[Vector2i, Array] = {} ## column -> its holds, the first that fits answers
var _gate: Array[Hold] = []
var _top := 11.0


## `mound`: how high the land's own mounds over the caves' mouths stand: there the ground is kept that much deeper.
func _init(mound := 0.0) -> void:
	var small: Dictionary = GameData.table("godot/dig_holds")
	var plan: Dictionary = GameData.table("layout").layout
	var kept: Dictionary = GameData.table("protected")
	var footing: float = small.footing
	stand = small.stand
	roots = small.roots
	_top = footing + 3.0
	# the Green Gate's wall crosses the whole country, a metre thicker where the road goes through it
	for one: Array in [[3.0, 400.0], [4.0, 11.0]]:
		_gate.append(_box(plan.GATE.x, 0.0, one[0], one[1], 0.0, ALL, GATE))
	_round(plan.HILL.x, plan.HILL.z, small.castle_round, ALL, CASTLE)
	_round(plan.VILLAGE.x, plan.VILLAGE.z, plan.VILLAGE.r, _top, VILLAGE)
	var plot: Dictionary = GameData.table("homestead").homestead.PLOT
	var wide: float = plot.cells * plot.step / 2.0
	_box(plot.x + wide, plot.z + wide, wide + 1.5, wide + 1.5, 0.0, _top, PLOT)
	_strip(plan.CREEK, CREEK_WIDE, _top, WATER)
	_strip(plan.RIVER, RIVER_WIDE, _top, WATER)
	for p: Dictionary in kept.protectedAnchors.PROTECTED_ANCHORS:
		if p.zone != "over":
			continue
		if p.kind == "route":
			var side: bool = p.halfWidth < 3.0
			_strip(p.points, SHOULDER - (SIDE_PATH if side else 0.0), footing + 1.0, ROAD)
			continue
		var r: float = p.get("radius", 4.0 if p.kind == "castle" else 2.0)
		_round(p.x, p.z, r, ALL if p.id.begins_with("boss") or p.id.begins_with("quest") or p.id.begins_with("castle") else _top, words(p.id))
	for p: Dictionary in kept.protectedVolumes.authoredBases:
		if p.zone == "over":
			_box(p.x, p.z, p.width / 2.0, p.depth / 2.0, p.get("yaw", 0.0), minf(_top, footing + 1.0 - p.low), words(p.id))
	for p: Dictionary in kept.protectedVolumes.authoredRounds:
		if p.zone == "over":
			_round(p.x, p.z, p.bottomRadius, footing + 1.0, words(p.id))
	var mouths: Array = GameData.table("caves").values().filter(func(c: Dictionary) -> bool: return c.host == "over")
	for p: Array in small.stands:
		var at_mouth := mouths.any(func(c: Dictionary) -> bool: return Vector2(p[0] - c.x, p[1] - c.z).length() < 1.0)
		_round(p[0], p[1], p[2], stand + (mound if at_mouth else 0.0), p[3])


## What the web game says of a protected place, by its id.
static func words(id: String) -> String:
	if id.begins_with("route") or id.contains("road") or id.contains("route") or id.contains("path"):
		return ROAD
	if id.begins_with("bridge"):
		return BRIDGE
	for part: String in ["foundation", "castle", "gate", "structure", "settlement"]:
		if id.contains(part):
			return WALLS
	return PLACE


## The Green Gate is open: its wall rests on its footing like any other.
func open_gate() -> void:
	for h in _gate:
		h.deep = _top
		h.why = WALLS


## Why the ground may not be broken `depth` metres under a place, or "".
func why(p: Vector2, depth: float) -> String:
	for h: Hold in _near.get(column(p), []):
		if depth < h.deep and h.has(p):
			return h.why
	return ""


## How deep the ground is kept under a place.
func deep(p: Vector2) -> float:
	var most := 0.0
	for h: Hold in _near.get(column(p), []):
		if h.deep > most and h.has(p):
			most = h.deep
	return most


## Is anything kept in a column of the ground at all?
func any(c: Vector2i) -> bool:
	return _near.has(c)


static func column(p: Vector2) -> Vector2i:
	return Vector2i((p / COLUMN).floor())


## A place of this game's own that must stay whole.
func add_box(box: Rect2, deep_: float, why_: String) -> void:
	var h := Hold.new()
	h.kind = BOX
	h.a = box.get_center()
	h.half = box.size / 2.0
	h.deep = deep_
	h.why = why_
	_add(h)


func add_round(at: Vector2, r: float, deep_: float, why_: String) -> void:
	var h := Hold.new()
	h.a = at
	h.r = r
	h.deep = deep_
	h.why = why_
	_add(h)


func _box(x: float, z: float, wide: float, long: float, turn: float, deep_: float, why_: String) -> Hold:
	var h := Hold.new()
	h.kind = BOX
	h.a = _here(x, z)
	h.half = Vector2(wide, long)
	h.turn = turn
	h.deep = deep_
	h.why = why_
	return _add(h)


func _round(x: float, z: float, r: float, deep_: float, why_: String) -> Hold:
	var h := Hold.new()
	h.a = _here(x, z)
	h.r = r
	h.deep = deep_
	h.why = why_
	return _add(h)


func _strip(points: Array, r: float, deep_: float, why_: String) -> void:
	for i in range(1, points.size()):
		var h := Hold.new()
		h.kind = STRIP
		h.a = _here(points[i - 1][0], points[i - 1][1])
		h.b = _here(points[i][0], points[i][1])
		h.r = r
		h.deep = deep_
		h.why = why_
		_add(h)


func _add(h: Hold) -> Hold:
	var box := h.box()
	var lo := column(box.position)
	var hi := column(box.end)
	for z in range(lo.y, hi.y + 1):
		for x in range(lo.x, hi.x + 1):
			var c := Vector2i(x, z)
			if not _near.has(c):
				_near[c] = []
			_near[c].append(h)
	return h


static func _here(x: float, z: float) -> Vector2:
	var p := GameData.from_web(x, z)
	return Vector2(p.x, p.z)
