class_name LandField
extends DeepField
## The rock under a land and what was dug in it. It knows which ground nobody may break, and where the ground itself is
## broken, for there the land's own surface has to give way (LandSite).

const NEAR := 1.5 ## metres under the grass: digging that comes this near opens the ground
const FIND_WIDE := 1.3 ## how far round a hoard or a rune stone the floor is kept
const FIND_DEEP := 2.0
const WALL := AABB(Vector3(-3.4, -0.5, -1.4), Vector3(6.8, 5.0, 4.2)) ## where a mouth's ore wall is struck: aside, up, in

const LEVEL := 0.3 ## metres over the grass where stone may still lie: a filled hole is level, not a heap
const ON_TOP := "Stone goes into a hole or a cave, not on top of the grass."

var bodies: Array[AABB] = [] ## where nothing may be laid just now, because somebody stands there
var land: CaveLand
var holds: LandHolds
var broken: Dictionary[Vector2i, bool] = {} ## columns (CaveLand.column) that are dug open
var walls: Dictionary[String, Dictionary] = {} ## caves an ore wall still shuts: id -> the wall's row in data/veins.json
var shut: Dictionary[int, String] = {} ## layers no pick may touch yet -> why
var sum := 0 ## the same number for the same digging, in whatever order it was done: two consoles compare it
var _trees: Dictionary[Vector2i, Array] = {} ## WildsShape.TREE_CELL square -> its trees


func _init(p_land: CaveLand, p_seed := 1234, p_holds: LandHolds = null) -> void:
	land = p_land
	holds = p_holds if p_holds else LandHolds.new(CaveLand.MOUND)
	super(p_seed)


func _source(p_seed: int) -> DeepSource:
	return LandRock.new(p_seed, land, holds)


func _begin(p_seed: int) -> void:
	broken.clear()
	sum = 0
	super(p_seed)
	walls.clear()
	for l in rock().net.live:
		var id: String = GameData.table("caves")[l.id].get("vein", "")
		for row: Dictionary in GameData.rows("veins"):
			if row.id == id:
				walls[l.id] = row


func rock() -> LandRock:
	return source


## Whole rock on another seed.
func start_anew(p_seed: int) -> void:
	_begin(p_seed)


## Has nobody dug here yet, or broken a wall?
func untouched() -> bool:
	return edits.is_empty() and sum == 0


## The ore wall before a cave falls. False if it had already, or there never was one.
func break_wall(cave: String) -> bool:
	if not walls.has(cave):
		return false
	sum ^= hash(walls[cave].id)
	return walls.erase(cave)


## The cave whose ore wall stands at a place, or "".
func wall_at(where: Vector3) -> String:
	for l in rock().net.live if not walls.is_empty() else []:
		if walls.has(l.id) and WALL.has_point(l.mouth.from_world(where)):
			return l.id
	return ""


## May stone be laid at a point? Nowhere a pick could not take it out again.
func may_lay(p: Vector3i) -> bool:
	if density_at(p) >= DeepRock.SURFACE or source.is_held(p) or rock().depth_at(p) < -LEVEL or why(p, 99) != "":
		return false
	var at := Vector3(p) * DeepRock.CELL
	return not bodies.any(func(b: AABB) -> bool: return b.has_point(at))


## The points one stone fills round a place, nearest first, as x, y, z after each other. Fewer in a tight corner, or none.
func room_for(where: Vector3) -> PackedInt32Array:
	var out := PackedInt32Array()
	for p in _ball(where, LAY_RADIUS):
		if out.size() >= PER_STONE * 3:
			break
		if may_lay(p):
			out.append_array([p.x, p.y, p.z])
	return out


## Is there still room for a stone that somebody else says they laid?
func is_room(points: PackedInt32Array, where: Vector3) -> bool:
	for i in range(0, points.size(), 3):
		var p := Vector3i(points[i], points[i + 1], points[i + 2])
		if (Vector3(p) * DeepRock.CELL).distance_to(where) > LAY_RADIUS + 0.01 or not may_lay(p):
			return false
	return true


## Fills them. What to draw again, as from dig().
func fill(points: PackedInt32Array) -> Dictionary:
	var out := {"changed": false, "cells": {}}
	for i in range(0, points.size(), 3):
		_edit(Vector3i(points[i], points[i + 1], points[i + 2]), 255, DeepRock.RUBBLE, out)
	return out


func why(p: Vector3i, pick_tier: int) -> String:
	var r := rock()
	if r.is_side(p.x, p.z):
		return LandHolds.LAND_ENDS
	var at := Vector2(p.x, p.z) * DeepRock.CELL
	var depth := r.depth_at(p)
	var no := holds.why(at, depth)
	if no == "" and depth < holds.stand and _rooted(at):
		no = holds.roots
	if no == "":
		no = shut.get(DeepRock.layer_of(p.y), "")
	for l in r.net.live if no == "" else []:
		if not l.holds(Vector3(p) * DeepRock.CELL):
			continue
		if walls.has(l.id) and pick_tier < int(walls[l.id].tier):
			return wall_words(walls[l.id], pick_tier)
		return _under_find(l, Vector3(p) * DeepRock.CELL)
	return no


## What was hidden or set up in a cave keeps the floor it stands on.
static func _under_find(l: CaveNet.Live, at: Vector3) -> String:
	for f in l.finds:
		var from: Vector3 = at - f.at
		if from.y > -FIND_DEEP and from.y < 1.0 and Vector2(from.x, from.z).length() < FIND_WIDE:
			return LandHolds.HOARD if f.kind == "cache" else LandHolds.RUNES
	return ""


## What the web game says to a pick that is not good enough for an ore wall (veinRefusal).
static func wall_words(wall: Dictionary, pick_tier: int) -> String:
	if pick_tier <= 0:
		return "The rock is packed tight with ore. It wants %s, and you carry no pick at all." % wall.needs
	return "Your pick skates off it. This wall wants %s or better." % wall.needs


## Is a place over a tree's roots?
func _rooted(at: Vector2) -> bool:
	var lo := ((at - Vector2.ONE * 1.5) / WildsShape.TREE_CELL).floor()
	var hi := ((at + Vector2.ONE * 1.5) / WildsShape.TREE_CELL).floor()
	for z in range(int(lo.y), int(hi.y) + 1):
		for x in range(int(lo.x), int(hi.x) + 1):
			var c := Vector2i(x, z)
			if not _trees.has(c):
				_trees[c] = land.trees(c)
			for t: Vector4 in _trees[c]:
				if Vector2(t.x, t.z).distance_to(at) < 0.4 * t.w + 0.71:
					return true
	return false


func _edit(p: Vector3i, density: int, material: int, out: Dictionary) -> void:
	var c := DeepRock.chunk_of(p)
	var i := DeepRock.index_of(p)
	_count(c, i, edits.get(c, {}).get(i, -1), density | material << 8)
	super(p, density, material, out)
	_breaks(p)


func apply(cells: Dictionary) -> bool:
	var before := {}
	for c: Vector3i in cells:
		before[c] = (edits.get(c, {}) as Dictionary).duplicate()
	if not super(cells):
		return false
	for c: Vector3i in cells:
		for i: int in cells[c]:
			_count(c, i, before[c].get(i, -1), cells[c][i])
			_breaks(c * DeepRock.SPAN + Vector3i(i & 15, i >> 8, (i >> 4) & 15))
	return true


func _count(c: Vector3i, i: int, was: int, is_: int) -> void:
	if was >= 0:
		sum ^= hash(Vector4i(c.x, c.y << 12 | i, c.z, was))
	sum ^= hash(Vector4i(c.x, c.y << 12 | i, c.z, is_))


func to_data() -> Dictionary:
	var d := super()
	var open: Array[String] = []
	for l in rock().net.live:
		if GameData.table("caves")[l.id].has("vein") and not walls.has(l.id):
			open.append(l.id)
	d.walls = open
	return d


func from_data(d: Dictionary) -> bool:
	if not super(d):
		return false
	var fallen: Variant = d.get("walls")
	for cave: Variant in fallen if fallen is Array else []:
		break_wall(str(cave))
	return true


## Is this column's ground drawn by the deep, not by the land?
func is_open(c: Vector2i) -> bool:
	return broken.has(c) or land.opens.has(c)


## A changed point near the grass opens its column, and the next one if the hole's rim comes near it: at a corner of what
## is open half a metre of the land's collider stays (TerrainMesher cuts each metre in two), and no hole may lie under that.
func _breaks(p: Vector3i) -> void:
	if p.y * DeepRock.CELL < land.height(p.x * DeepRock.CELL, p.z * DeepRock.CELL) - NEAR:
		return
	var at := Vector2i(p.x >> 4, p.z >> 4)
	var i := p.x & 15
	var j := p.z & 15
	var xs: Array[int] = [0]
	var zs: Array[int] = [0]
	if i >= 12:
		xs.append(1)
	elif i <= 2:
		xs.append(-1)
	if j >= 12:
		zs.append(1)
	elif j <= 2:
		zs.append(-1)
	for z in zs:
		for x in xs:
			broken[at + Vector2i(x, z)] = true


## The density at a point as far as it is known: where the rock is not grown just now, all under the ground is rock.
func guess(p: Vector3i) -> int:
	if chunks.has(DeepRock.chunk_of(p)):
		return density_at(p)
	return 255 if rock().depth_at(p) > 0.0 else 0


## Is there rock at a place? Between the points it is as the surface is drawn, near enough.
func solid_at(where: Vector3) -> bool:
	return thick(where) >= DeepRock.SURFACE


## The density at any place, from the eight points round it.
func thick(where: Vector3) -> float:
	var p := where / DeepRock.CELL
	var a := Vector3i(p.floor())
	var t := p - Vector3(a)
	var d := 0.0
	for k in 8:
		var o := DigMesher.CORNERS[k]
		d += density_at(a + o) * (t.x if o.x else 1.0 - t.x) * (t.y if o.y else 1.0 - t.y) * (t.z if o.z else 1.0 - t.z)
	return d


## The first floor at or under a place in the open, down to 8 m; the place's own height if it is in rock.
func floor_at(where: Vector3) -> float:
	var y := where.y
	var before := thick(where)
	if before >= DeepRock.SURFACE:
		return y
	for i in 32:
		var next := thick(Vector3(where.x, y - 0.25, where.z))
		if next >= DeepRock.SURFACE:
			return y - 0.25 * (DeepRock.SURFACE - before) / (next - before)
		y -= 0.25
		before = next
	return -INF


## How high the ground is over a place.
func top_of(x: float, z: float) -> float:
	return floor_at(Vector3(x, land.height(x, z) + 1.5, z))
