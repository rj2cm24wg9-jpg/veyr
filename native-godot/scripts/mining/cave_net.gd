class_name CaveNet
extends RefCounted
## Where the caves of a land run: rooms on their floors and the ways between them, worked out from the seed a cell at a
## time and the same every time. It is only a plan: LandRock cuts it out of the rock. Any thread may ask it.
##
## The live game's caves (data/cave_layouts.json) lie behind their mouths, room for room as they are there. One walks in
## here instead of being set down inside, so a burrow leads from each mouth to the cave's own door, as long and as far round
## as the land over it asks. From the last room of each a way goes down to a net under the whole land: on each of five
## levels a chamber in every 44 m cell, each joined to its neighbour toward the middle, so from any of them there is a way
## to every other. Some have a second way, so it is no tree to walk back down. A way leads to the next level in the middle
## cell and in about one of nine others. Where a way crosses a wider hollow under it, its floor stays as a bridge.

const CELL := 44.0
const LEVELS := 5
const LEVEL := 22.5 ## from one level's floors to the next one's
const TOP := -21.5 ## the highest floor of the first level: its roofs stay under the floors of the live caves
const STEEP := 0.5 ## metres down for each metre along
const SILL := 1.0 ## how far past a room's wall a way stays level, so two that leave it side by side have parted by then
const CLEAR := 4.8 ## how far apart two ways stay where one runs over the other
const SIDE := 27.0 ## how far a chamber's cell keeps from the land's end
const COVER := 2.5 ## rock wanted over a live cave's room
const THIN := 1.2 ## and over the burrow that leads to it
const APART := 12.0 ## rock wanted between two live caves
const FALL := 0.055 ## how much the floor of a live cave sinks with each metre, where nothing asks for more
const HEADROOM := 4.6 ## in its ways
const BURROW := 3.8 ## and in the burrow
const HULL := 3.0 ## how much rock round a cave belongs to it

enum { OPEN, PILLAR, WAY, PLUG, SEAM }


class Room:
	extends RefCounted
	var at := Vector3.ZERO ## the middle of its floor
	var r := 5.0
	var cap := 5.0 ## how high its roof stands
	var lobes := Vector3.ZERO ## so that none is quite round
	var turned := 0.0 ## which way its own x runs
	var pool := 0.0 ## how deep the basin in its floor is
	var role := "chamber"
	var level := -1 ## which level of the net it is on; the live caves lie above them

	## How far its wall is from its middle on one side.
	func wide(side: float) -> float:
		return CaveNet.wall(r, lobes, side - turned)


class Shape:
	extends RefCounted
	var kind := OPEN
	var a := Vector3.ZERO ## for a piece of a way, its floor from here
	var b := Vector3.ZERO ## to here
	var turn_a := Vector2.ZERO ## which way the whole way runs at a, if another piece ends there: each keeps to its own side
	var turn_b := Vector2.ZERO
	var w := 1.0 ## a room's radius, or half a way's width
	var cap := 3.0
	var lobes := Vector3.ZERO
	var turned := 0.0
	var pool := 0.0
	var ore := 0
	var lo := Vector3.ZERO
	var hi := Vector3.ZERO


class Cell:
	extends RefCounted
	var room: Room
	var ways: Array[PackedVector3Array] = []
	var shapes: Array[Shape] = []
	var lo := Vector3.INF
	var hi := -Vector3.INF


## One of the live game's caves.
class Live:
	extends RefCounted
	var id := ""
	var mouth: CaveLand.Mouth
	var at := Vector2.ZERO ## its door, where its own plan begins
	var into := Vector2.ZERO
	var aside := Vector2.ZERO
	var rooms: Array[Room] = []
	var ways: Array[PackedVector3Array] = [] ## first the burrow, then its own, then the way down to the net
	var own := 0 ## how many of them are the cave's own
	var last: Room ## where the way down begins
	var finds: Array[Dictionary] = [] ## {id, kind, at, loot, text}
	var spawns: Array[Dictionary] = [] ## {key, kind, at}
	var lo := Vector3.INF
	var hi := -Vector3.INF

	## A place of its plan (x aside, z inward) in the world.
	func place(x: float, z: float) -> Vector2:
		return at + aside * x + into * z

	## The room a place is in, or the nearest.
	func room_at(p: Vector3) -> Room:
		var best := rooms[0]
		for r in rooms:
			if _off(p, r) < _off(p, best):
				best = r
		return best

	static func _off(p: Vector3, r: Room) -> float:
		return Vector2(p.x - r.at.x, p.z - r.at.z).length() / r.r

	## Is a place in the cave or in the rock that is its wall?
	func holds(p: Vector3) -> bool:
		if p.x < lo.x or p.y < lo.y or p.z < lo.z or p.x > hi.x or p.y > hi.y or p.z > hi.z:
			return false
		var flat := Vector2(p.x, p.z)
		for r in rooms:
			var up := p.y - r.at.y
			if up > -HULL and up < r.cap + HULL and flat.distance_to(Vector2(r.at.x, r.at.z)) < r.r * 1.2 + HULL:
				return true
		for w in ways.slice(0, own):
			for i in range(1, w.size()):
				var q := Geometry3D.get_closest_point_to_segment(p, w[i - 1], w[i])
				if p.y - q.y > -HULL and p.y - q.y < HEADROOM + HULL and flat.distance_to(Vector2(q.x, q.z)) < 2.0 + HULL:
					return true
		return false


var world_seed: int
var live: Array[Live] = []
var cells := Rect2i() ## which chambers there are: the first, and how many each way
var _edge := Rect2() ## no way leaves this
var _fixed: Array[Shape] = []
var _cells: Dictionary[Vector3i, Cell] = {}
var _downs: Dictionary[Vector3i, PackedVector3Array] = {}
var _lock := Mutex.new()


func _init(p_seed: int, land: CaveLand, holds: LandHolds = null) -> void:
	world_seed = p_seed
	_edge = land.bounds.grow(-18.0)
	var first := Vector2i(((land.bounds.position + Vector2.ONE * SIDE) / CELL).ceil())
	cells = Rect2i(first, Vector2i(((land.bounds.end - Vector2.ONE * SIDE) / CELL).floor()) - first + Vector2i.ONE)
	for m in land.mouths:
		live.append(_live(m, land, holds))
	# only when all of them have their places: a way down keeps clear of the others too
	for l in live:
		_join(l)


## 0 to 1, always the same for the same place and question.
func _dice(at: Vector3i, n: int) -> float:
	return DeepRock.dice(world_seed ^ (n * 0x9e3779b1), at.x, at.y, at.z) / 16777216.0


## A cell of the net: x and z from the middle, y the level, 0 at the top.
func cell(at: Vector3i) -> Cell:
	_lock.lock()
	var found: Cell = _cells.get(at)
	if found == null:
		found = _make(at)
		_cells[at] = found
	_lock.unlock()
	return found


func in_net(at: Vector3i) -> bool:
	return cells.has_point(Vector2i(at.x, at.z)) and at.y >= 0 and at.y < LEVELS


func cell_of(where: Vector3) -> Vector3i:
	return Vector3i(clampi(roundi(where.x / CELL), cells.position.x, cells.end.x - 1), clampi(floori((TOP + 10.0 - where.y) / LEVEL), 0, LEVELS - 1),
			clampi(roundi(where.z / CELL), cells.position.y, cells.end.y - 1))


## Everything that is cut inside a box.
func near(lo: Vector3, hi: Vector3) -> Array[Shape]:
	var out: Array[Shape] = []
	for s in _fixed:
		if _meet(s.lo, s.hi, lo, hi):
			out.append(s)
	var mid := Vector2i(roundi((lo.x + hi.x) / 2.0 / CELL), roundi((lo.z + hi.z) / 2.0 / CELL))
	for level in LEVELS:
		var floor_ := TOP - LEVEL * level
		if lo.y > floor_ + 14.0 or hi.y < floor_ - LEVEL - 6.0:
			continue
		for z in range(maxi(mid.y - 2, cells.position.y), mini(mid.y + 3, cells.end.y)):
			for x in range(maxi(mid.x - 2, cells.position.x), mini(mid.x + 3, cells.end.x)):
				var c := cell(Vector3i(x, level, z))
				if _meet(c.lo, c.hi, lo, hi):
					for s in c.shapes:
						if _meet(s.lo, s.hi, lo, hi):
							out.append(s)
	return out


static func _meet(alo: Vector3, ahi: Vector3, blo: Vector3, bhi: Vector3) -> bool:
	return alo.x <= bhi.x and ahi.x >= blo.x and alo.y <= bhi.y and ahi.y >= blo.y and alo.z <= bhi.z and ahi.z >= blo.z


# ------------------------------------------------------------------ the net

## A chamber alone, without its ways. Needs no lock.
func room(at: Vector3i) -> Room:
	var r := Room.new()
	r.level = at.y
	r.at = Vector3(at.x * CELL + 16.0 * (_dice(at, 0) - 0.5), TOP - LEVEL * at.y - 3.5 * _dice(at, 1), at.z * CELL + 16.0 * (_dice(at, 2) - 0.5))
	r.r = 4.6 + 4.4 * _dice(at, 3)
	r.cap = 4.0 + 2.0 * _dice(at, 4)
	if at.y > 0 and _dice(at, 5) < 0.14:
		r.role = "great"
		r.r = 12.5 + 3.5 * _dice(at, 6)
		r.cap = 9.0 + 3.0 * _dice(at, 7)
	r.lobes = Vector3(_dice(at, 8), _dice(at, 9), _dice(at, 13)) * TAU
	var side := Vector2.ONE * (r.r * 1.21 + 4.0 - 18.0)
	r.at.x = clampf(r.at.x, _edge.position.x + side.x, _edge.end.x - side.x)
	r.at.z = clampf(r.at.z, _edge.position.y + side.y, _edge.end.y - side.y)
	return r


## The cells a chamber has a way to, on its own level. Each goes nearer the middle, so all of them lead there.
func toward(at: Vector3i) -> Array[Vector3i]:
	var out: Array[Vector3i] = []
	if at.x != 0:
		out.append(at - Vector3i(signi(at.x), 0, 0))
	if at.z != 0:
		out.append(at - Vector3i(0, 0, signi(at.z)))
	if out.size() == 2:
		if _dice(at, 10) < 0.5:
			out.reverse()
		if _dice(at, 11) > 0.35:
			out.pop_back()
	return out


## Never from two chambers side by side, so their loops do not meet.
func has_way_down(at: Vector3i) -> bool:
	if at.y >= LEVELS - 1:
		return false
	if at.x == 0 and at.z == 0:
		return true
	var mine := _dice(at, 12)
	for z in range(at.z - 1, at.z + 2):
		for x in range(at.x - 1, at.x + 2):
			if x == 0 and z == 0 or (x != at.x or z != at.z) and _dice(Vector3i(x, at.y, z), 12) <= mine:
				return false
	return true


func _make(at: Vector3i) -> Cell:
	var c := Cell.new()
	c.room = room(at)
	_cut_room(c.room, c.shapes)
	if c.room.r > 7.5:
		# columns of rock left standing in the wide ones
		var n := 4 if c.room.role == "great" else 1
		for i in n:
			var turn := TAU * (i + _dice(at, 20 + i)) / n
			var s := _shape(PILLAR, c.room.at + Vector3(cos(turn), 0, sin(turn)) * c.room.r * 0.52, c.room.at, 0.8 + 0.8 * _dice(at, 24 + i), c.room.cap + 1.0)
			s.b = s.a
			c.shapes.append(s)
	for other in toward(at):
		c.ways.append(_across(at, other))
	if has_way_down(at):
		c.ways.append(_down(at))
	for i in c.ways.size():
		_cut_way(c.ways[i], 1.5 + 1.0 * _dice(at, 34 + i), 3.4 + 1.4 * _dice(at, 37 + i), c.shapes)
	for s in c.shapes:
		c.lo = c.lo.min(s.lo)
		c.hi = c.hi.max(s.hi)
	return c


static func _flat(v: Vector3) -> Vector2:
	return Vector2(v.x, v.z)


## The way to a neighbour on the same level: a little to one side, and a turn or two.
func _across(at: Vector3i, other: Vector3i) -> PackedVector3Array:
	var n := 40 if at.x != other.x else 44
	var a := room(at)
	var b := room(other)
	var p := _flat(a.at)
	var q := _flat(b.at)
	return _through(a, b, (p + q) / 2.0 + (q - p).orthogonal().normalized() * 9.0 * (_dice(at, n) - 0.5), at, n + 1)


## The way to the level below, far enough round that it is nowhere too steep. Call it with the lock held.
func _down(at: Vector3i) -> PackedVector3Array:
	if not _downs.has(at):
		var under := at + Vector3i(0, 1, 0)
		var over := at - Vector3i(0, 1, 0)
		var taken := _level_ways(at)
		if at.y > 0 and has_way_down(over):
			taken.append(_back(_down(over)))
		_downs[at] = _round(room(at), room(under), taken, _level_ways(under), at, 48)
	return _downs[at]


## The ways of a chamber on its own level, each from the chamber outward.
func _level_ways(at: Vector3i) -> Array[PackedVector3Array]:
	var out: Array[PackedVector3Array] = []
	for other in toward(at):
		out.append(_across(at, other))
	for o: Vector3i in [Vector3i(1, 0, 0), Vector3i(-1, 0, 0), Vector3i(0, 0, 1), Vector3i(0, 0, -1)]:
		if in_net(at + o) and at in toward(at + o):
			out.append(_back(_across(at + o, at)))
	return out


static func _back(way: PackedVector3Array) -> PackedVector3Array:
	way = way.duplicate()
	way.reverse()
	return way


## The angle at which a way leaves its room.
static func _leaves(way: PackedVector3Array) -> float:
	for i in range(1, way.size()):
		var out := _flat(way[i] - way[0])
		if out.length() > 2.0:
			return out.angle()
	return 0.0


## A way between two rooms that need not lie far enough apart for it: a loop or a bend, which swings out as far as it must
## to come down gently. It keeps apart from itself, from the ways both rooms have, given from the room outward, from
## `others` and from `rooms`.
func _round(a: Room, b: Room, from_a: Array[PackedVector3Array], from_b: Array[PackedVector3Array], at: Vector3i, n: int,
		others := PackedVector3Array(), rooms: Array[Room] = []) -> PackedVector3Array:
	var p := _flat(a.at)
	var q := _flat(b.at)
	var to := (q - p).angle()
	var near_ := p.distance_to(q) < 25.0
	var turn := TAU * _dice(at, n) / 16.0
	var sides: Array = []
	for k in 16:
		var side := turn + TAU * k / 16.0
		sides.append([side, _gap(side, from_a) + 0.12 * cos(side - to), _gap(side, from_b) - 0.12 * cos(side - to)])
	var tries: Array = []
	for one: Array in sides:
		for two: Array in sides:
			var score: float = minf(one[1], two[2])
			if near_:
				score = minf(score, absf(angle_difference(one[0], two[0])) - 0.4)
			tries.append([-score, one[0], two[0]])
	tries.sort()
	for w in from_a + from_b:
		others.append_array(_beads(w))
	var need := absf(a.at.y - b.at.y) / STEEP + a.r + b.r + 2.0 * SILL + 2.0
	var best := PackedVector3Array()
	var most := -INF
	for wider: float in [1.0, 1.3, 1.7]:
		for t: Array in tries:
			var low := 6.0
			var high := 90.0
			for i in 9:
				var arm := (low + high) / 2.0
				if _length(_swing(p, q, t[1], t[2], arm, 12)) < need * wider:
					low = arm
				else:
					high = arm
			var pieces := maxi(4, roundi(_length(_swing(p, q, t[1], t[2], high, 24)) / 5.0))
			var way := graded(_swing(p, q, t[1], t[2], high, pieces), a, b)
			var free := _free(way, others, most, rooms, a, b)
			if free > most:
				most = free
				best = way
			if free >= CLEAR:
				return best
	return best


static func _gap(side: float, taken: Array[PackedVector3Array]) -> float:
	var gap := 1.0
	for w in taken:
		gap = minf(gap, absf(angle_difference(_leaves(w), side)))
	return gap


static func _beads(way: PackedVector3Array) -> PackedVector3Array:
	var out := PackedVector3Array()
	for i in range(1, way.size()):
		var n := maxi(1, roundi(way[i].distance_to(way[i - 1]) / 2.5))
		for k in n:
			out.append(way[i - 1].lerp(way[i], float(k) / n))
	return out


## How far a way keeps from itself, from others and from rooms where one would cut into the other's floor or roof; less than
## nothing outside the land. It stops as soon as it is no better than `enough`. `a` and `b` are the rooms it joins.
func _free(way: PackedVector3Array, others: PackedVector3Array, enough: float, rooms: Array[Room] = [], a: Room = null, b: Room = null) -> float:
	for p in way:
		if not _edge.has_point(Vector2(p.x, p.z)):
			return -1.0
	var line := _beads(way)
	var least := CLEAR + 1.0
	for i in line.size():
		var p := line[i]
		for k in range(i + 3, line.size()):
			var down := absf(p.y - line[k].y)
			if down > 5.5:
				break
			if down > 0.9:
				least = minf(least, Vector2(p.x - line[k].x, p.z - line[k].z).length())
		for o in others:
			var down := absf(p.y - o.y)
			if down < 5.5 and down > 0.9:
				least = minf(least, Vector2(p.x - o.x, p.z - o.z).length())
		for r in rooms:
			var up := p.y - r.at.y
			# on its way out of its own rooms it does pass them
			if up < -5.5 or up > r.cap + 1.0 or r == a and i * 2.5 < r.r + 8.0 or r == b and (line.size() - i) * 2.5 < r.r + 8.0:
				continue
			least = minf(least, Vector2(p.x - r.at.x, p.z - r.at.z).length() - r.r * 1.2 - 1.1 + 1.3)
		if least <= enough:
			break
	return least


static func _swing(p: Vector2, q: Vector2, first: float, second: float, arm: float, n: int) -> Array[Vector2]:
	var out: Array[Vector2] = []
	for i in n + 1:
		out.append(p.bezier_interpolate(p + Vector2.from_angle(first) * arm, q + Vector2.from_angle(second) * arm, q, float(i) / n))
	return out


static func _length(line: Array[Vector2]) -> float:
	var sum := 0.0
	for i in range(1, line.size()):
		sum += line[i].distance_to(line[i - 1])
	return sum


func _through(a: Room, b: Room, mid: Vector2, at: Vector3i, n: int) -> PackedVector3Array:
	var line: Array[Vector2] = [_flat(a.at)]
	for to: Vector2 in [mid, _flat(b.at)]:
		var from := line[-1]
		if from.distance_to(to) > 24.0:
			line.append((from + to) / 2.0 + (to - from).orthogonal().normalized() * 6.0 * (_dice(at, n) - 0.5))
		n += 1
		line.append(to)
	return graded(line, a, b)


## Gives a line its floor: level inside both rooms and one even slope between them.
static func graded(line: Array[Vector2], a: Room, b: Room) -> PackedVector3Array:
	var total := _length(line)
	var from := minf(a.r + SILL, total * 0.4)
	var to := total - minf(b.r + SILL, total * 0.4)
	var out := PackedVector3Array()
	var gone := 0.0
	for i in line.size():
		var step := line[i].distance_to(line[i - 1]) if i > 0 else 0.0
		for edge: float in [from, to]:
			if i > 0 and edge > gone + 0.01 and edge < gone + step - 0.01:
				var p := line[i - 1].lerp(line[i], (edge - gone) / step)
				out.append(Vector3(p.x, a.at.y if edge == from else b.at.y, p.y))
		gone += step
		out.append(Vector3(line[i].x, lerpf(a.at.y, b.at.y, clampf((gone - from) / (to - from), 0.0, 1.0)), line[i].y))
	return out


# ------------------------------------------------------------------ the shapes that are cut

## The live game's walls (web/src/game/data/caves.ts, wobble): how far a room's wall is from its middle at an angle of its own.
static func wall(r: float, lobes: Vector3, side: float) -> float:
	return r * (1.0 + 0.1 * sin(3.0 * side + lobes.x) + 0.07 * sin(5.0 * side + lobes.y) + 0.04 * sin(8.0 * side + lobes.z))


## And its roofs (web/src/game/world/caveField.ts, vault): how high one stands `in_` metres in from the wall. The walls rise
## fast, then the vault flattens under its cap; less than nothing where the wall has met the floor.
static func roof(in_: float, cap: float) -> float:
	return 1.7 + 1.55 * in_ if in_ <= 0.0 else 1.7 + (cap - 1.7) * (1.0 - exp(-in_ / maxf(0.6, cap * 0.32)))


static func _shape(kind: int, a: Vector3, b: Vector3, w: float, cap: float) -> Shape:
	var s := Shape.new()
	s.kind = kind
	s.a = a
	s.b = b
	s.w = w
	s.cap = cap
	var wide := w * 1.21 + 1.7
	s.lo = a.min(b) - Vector3(wide, 1.2, wide)
	s.hi = a.max(b) + Vector3(wide, cap + 1.2, wide)
	return s


static func _cut_room(r: Room, into: Array[Shape]) -> void:
	var s := _shape(OPEN, r.at, r.at, r.r, r.cap)
	s.lobes = r.lobes
	s.turned = r.turned
	s.pool = r.pool
	s.lo.y -= r.pool
	into.append(s)


static func _cut_way(pts: PackedVector3Array, w: float, cap: float, into: Array[Shape]) -> void:
	var before: Shape
	var was := Vector2.ZERO
	for i in range(1, pts.size()):
		var s := _shape(WAY, pts[i - 1], pts[i], w, cap)
		var runs := _flat(s.b - s.a).normalized()
		if before:
			s.turn_a = was + runs
			before.turn_b = s.turn_a
		into.append(s)
		before = s
		was = runs


# ------------------------------------------------------------------ the live game's caves

func _live(m: CaveLand.Mouth, land: CaveLand, holds: LandHolds) -> Live:
	var plan: Dictionary = GameData.table("cave_layouts")[m.id]
	var out: Live
	var least := INF
	# the least turn that brings all of it under this land, and under nothing that must stay whole
	for i in 25:
		var turn := deg_to_rad(15.0 * ((i + 1) >> 1) * (1.0 if i & 1 else -1.0))
		var l := _lay_out(m, plan, turn, land)
		var wrong := _misfit(l, plan, land, holds)
		if wrong + 0.001 * i < least:
			least = wrong + 0.001 * i
			out = l
		if wrong == 0.0:
			break
	_cut_way(out.ways[0], 2.0, BURROW, _fixed)
	for i in range(1, out.ways.size()):
		var t: Dictionary = plan.tunnels[i]
		_cut_way(out.ways[i], maxf(1.2, t.w), 3.4 if t.crawl else HEADROOM, _fixed)
	for r in out.rooms:
		_cut_room(r, _fixed)
		out.lo = out.lo.min(r.at - Vector3(r.r * 1.2, 0, r.r * 1.2) - Vector3.ONE * HULL)
		out.hi = out.hi.max(r.at + Vector3(r.r * 1.2, r.cap, r.r * 1.2) + Vector3.ONE * HULL)
	out.own = out.ways.size()
	for w in out.ways:
		for p in w:
			out.lo = out.lo.min(p - Vector3.ONE * (HULL + 2.0))
			out.hi = out.hi.max(p + Vector3(2.0, HEADROOM, 2.0) + Vector3.ONE * HULL)
	for s: Dictionary in plan.seams:
		if s.ore == "stone":
			continue # as all of the rock is
		var r := _room_of(out, plan, s.x, s.z)
		# into the wall, at the height of a swing
		var side := out.place(s.x, s.z) - _flat(r.at)
		var p := _flat(r.at) + side.normalized() * (r.wide(side.angle()) + 0.3)
		_ball(SEAM, Vector3(p.x, r.at.y + 1.3, p.y), 1.5, DeepRock.ORE.find_key(s.ore))
	for f: Dictionary in plan.finds:
		out.finds.append({"id": f.id, "kind": f.kind, "at": _spot(out, plan, f.x, f.z), "loot": f.get("loot", []), "text": f.text})
	for s: Dictionary in plan.spawns:
		out.spawns.append({"key": s.key, "kind": s.kind, "at": _spot(out, plan, s.x, s.z)})
	return out


## The cave with its burrow turned so far round, no longer than it must be for every room to lie under enough rock.
func _lay_out(m: CaveLand.Mouth, plan: Dictionary, turn: float, land: CaveLand) -> Live:
	var out := Live.new()
	out.id = m.id
	out.mouth = m
	out.into = m.into.rotated(turn)
	out.aside = m.aside.rotated(turn)
	var first: Dictionary = plan.rooms[0]
	var below := _below(plan)
	var line: Array[Vector2] = []
	var deep := 0.0
	var run := 0.0
	for long in range(8, 31):
		line = [m.at]
		var p := m.at
		var to := m.into
		for i in long * 2:
			var d := (i + 0.5) * 0.5
			if d > 3.0 and d < long - 1.0:
				to = to.rotated(turn / (long - 4.0) * 0.5)
			p += to * 0.5
			if i % 3 == 2 or i == long * 2 - 1:
				line.append(p)
		out.at = p
		run = long + first.z - first.r - 2.0 * SILL
		# the ground over a room says how low its floor must lie, and the ways to it how much of that the first may leave to them
		deep = 1.0
		for i in plan.rooms.size():
			var row: Dictionary = plan.rooms[i]
			deep = maxf(deep, m.ground - (_lowest(land, out.place(row.x, row.z), row.r) - COVER - maxf(row.cap, HEADROOM)) - below[i])
		if deep <= STEEP * run:
			# and nowhere thin over the way there
			var gone := 0.0
			for i in range(1, line.size()):
				gone += line[i].distance_to(line[i - 1])
				if gone > 3.0:
					deep = maxf(deep, (m.ground - land.height(line[i].x, line[i].y) + BURROW + THIN) * run / (gone - SILL))
			break
	deep = minf(deep, STEEP * run)
	for row: Dictionary in plan.rooms:
		var r := Room.new()
		var p := out.place(row.x, row.z)
		r.at = Vector3(p.x, 0, p.y)
		r.r = row.r
		r.cap = maxf(row.cap, HEADROOM)
		r.lobes = Vector3(row.wall_phase[0], row.wall_phase[1], row.wall_phase[2])
		r.turned = out.aside.angle()
		r.pool = 0.55 if row.role == "lake" or row.role == "falls" else 0.0
		r.role = row.role
		out.rooms.append(r)
	var sill := Room.new()
	sill.at = Vector3(m.at.x, m.ground, m.at.y)
	sill.r = 0.0
	_settle(out.rooms[0], m.ground - deep, land)
	line.append(_flat(out.rooms[0].at))
	var burrow := graded(line, sill, out.rooms[0])
	var before := m.place(0, -2)
	burrow.insert(0, Vector3(before.x, m.ground, before.y))
	out.ways.append(burrow)
	out.last = out.rooms[0]
	for t: Dictionary in plan.tunnels.slice(1):
		var a := out.rooms[_index_of(plan, t.pts[0][0], t.pts[0][1])]
		var b := out.rooms[_index_of(plan, t.pts[-1][0], t.pts[-1][1])]
		var way: Array[Vector2] = []
		for p in _middle(plan, t):
			way.append(out.place(p.x, p.y))
		# as deep as the live game's, or deeper where the ground over it asks for it, but never too steep
		var low := _lowest(land, _flat(b.at), b.r) - COVER - b.cap
		_settle(b, maxf(minf(a.at.y - FALL * _length(way), low), a.at.y - _drop(plan, t)), land)
		out.ways.append(graded(way, a, b))
		if not plan.rooms[out.rooms.find(b)].branch:
			out.last = b
	return out


## Lays a room's floor, and its roof as high as the ground over it lets it be.
static func _settle(r: Room, floor_: float, land: CaveLand) -> void:
	r.at.y = floor_
	r.cap = clampf(_lowest(land, _flat(r.at), r.r) - COVER - floor_, 3.2, r.cap)


## The line of a cave's way in its own plan, from the middle of one room to the middle of the next: a crawl goes only from
## wall to wall there, and here its floor must be level in both.
static func _middle(plan: Dictionary, t: Dictionary) -> Array[Vector2]:
	var out: Array[Vector2] = []
	for p: Array in t.pts:
		out.append(Vector2(p[0], p[1]))
	if t.crawl:
		var a: Dictionary = plan.rooms[_index_of(plan, t.pts[0][0], t.pts[0][1])]
		var b: Dictionary = plan.rooms[_index_of(plan, t.pts[-1][0], t.pts[-1][1])]
		out = [Vector2(a.x, a.z), out[0], out[-1], Vector2(b.x, b.z)]
	return out


## How much deeper the far end of a way may lie than its near one.
static func _drop(plan: Dictionary, t: Dictionary) -> float:
	var a: Dictionary = plan.rooms[_index_of(plan, t.pts[0][0], t.pts[0][1])]
	var b: Dictionary = plan.rooms[_index_of(plan, t.pts[-1][0], t.pts[-1][1])]
	return STEEP * maxf(2.0, _length(_middle(plan, t)) - a.r - b.r - 2.0 * SILL)


## How much deeper than the first room each may lie.
static func _below(plan: Dictionary) -> PackedFloat32Array:
	var out := PackedFloat32Array()
	out.resize(plan.rooms.size())
	for t: Dictionary in plan.tunnels.slice(1):
		out[_index_of(plan, t.pts[-1][0], t.pts[-1][1])] = out[_index_of(plan, t.pts[0][0], t.pts[0][1])] + _drop(plan, t)
	return out


## How badly a cave lies: metres past the land's end, places under ground that is kept whole all the way down, what its
## roofs lost, how far it comes down among the net's chambers, and how much too near another cave it is.
func _misfit(l: Live, plan: Dictionary, land: CaveLand, holds: LandHolds) -> float:
	var wrong := 0.0
	var inner := land.bounds.grow(-8.0)
	for i in l.rooms.size():
		var r := l.rooms[i]
		var p := _flat(r.at)
		var past := (p - p.clamp(inner.position + Vector2.ONE * r.r, inner.end - Vector2.ONE * r.r)).length()
		wrong += past + maxf(0.0, float(plan.rooms[i].cap) - 1.0 - r.cap) + maxf(0.0, TOP + 7.0 - r.at.y)
		for k in 9:
			var q := p + (Vector2.from_angle(TAU * k / 8.0) * (r.r + 1.0) if k < 8 else Vector2.ZERO)
			if holds and holds.deep(q) >= LandHolds.ALL:
				wrong += 1.0
		for other in live:
			for o in other.rooms:
				wrong += maxf(0.0, APART - p.distance_to(_flat(o.at)) + 1.2 * (r.r + o.r))
	return wrong


## The lowest ground over a round place.
static func _lowest(land: CaveLand, p: Vector2, r: float) -> float:
	var low := land.height(p.x, p.y)
	for i in 12:
		var q := p + Vector2.from_angle(TAU * i / 12.0) * r
		low = minf(low, land.height(q.x, q.y))
	return low


## The way from a cave's last room down to the nearest chamber of the net.
func _join(out: Live) -> void:
	var home := cell_of(out.last.at)
	home.y = 0
	var best := home
	for z in range(home.z - 1, home.z + 2):
		for x in range(home.x - 1, home.x + 2):
			var other := Vector3i(x, 0, z)
			if in_net(other) and room(other).at.distance_to(out.last.at) < room(best).at.distance_to(out.last.at):
				best = other
	var taken: Array[PackedVector3Array] = []
	for w in out.ways:
		if w[-1] == out.last.at:
			taken.append(_back(w))
		elif w[0] == out.last.at:
			taken.append(w)
	var around := PackedVector3Array()
	for z in range(best.z - 1, best.z + 2):
		for x in range(best.x - 1, best.x + 2):
			var other := Vector3i(x, 0, z)
			if in_net(other):
				for w in _level_ways(other):
					around.append_array(_beads(w))
				if has_way_down(other):
					around.append_array(_beads(_down(other)))
	var rooms: Array[Room] = []
	for l in live:
		rooms.append_array(l.rooms)
		for w in l.ways:
			if l != out or not w in taken and _back(w) not in taken:
				around.append_array(_beads(w))
	var down := _round(out.last, room(best), taken, _level_ways(best), home, 60, around, rooms)
	out.ways.append(down)
	_cut_way(down, 1.8, 3.6, _fixed)
	if GameData.table("caves")[out.id].has("vein"):
		# an ore wall shuts its mouth, so from below it is shut as well: by a fall of stones, with a seam that shows where
		_ball(PLUG, _along(down, out.last.r + 4.0) + Vector3.UP * 1.2, 3.2, 0)
		_ball(SEAM, _along(down, out.last.r + 1.6) + Vector3.UP * 1.3, 1.5, DeepRock.DUSKQUARTZ)


## The place so many metres along a way.
static func _along(way: PackedVector3Array, far: float) -> Vector3:
	for i in range(1, way.size()):
		var step := way[i].distance_to(way[i - 1])
		if step >= far:
			return way[i - 1].lerp(way[i], far / step)
		far -= step
	return way[-1]


func _ball(kind: int, at: Vector3, r: float, ore: int) -> void:
	var s := _shape(kind, at, at, r, 0.0)
	s.lo = at - Vector3.ONE * (r + 0.7)
	s.hi = at + Vector3.ONE * (r + 0.7)
	s.ore = ore
	_fixed.append(s)


## The room a place of a plan belongs to.
static func _index_of(plan: Dictionary, x: float, z: float) -> int:
	var best := 0
	var near_ := INF
	for i in plan.rooms.size():
		var row: Dictionary = plan.rooms[i]
		var d := Vector2(row.x, row.z).distance_to(Vector2(x, z)) / float(row.r)
		if d < near_:
			near_ = d
			best = i
	return best


static func _room_of(of: Live, plan: Dictionary, x: float, z: float) -> Room:
	return of.rooms[_index_of(plan, x, z)]


## Where a place of a plan is here, on its room's floor.
static func _spot(of: Live, plan: Dictionary, x: float, z: float) -> Vector3:
	var p := of.place(x, z)
	return Vector3(p.x, _room_of(of, plan, x, z).at.y, p.y)
