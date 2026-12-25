class_name CaveNet
extends RefCounted
## Where the caves of a land run: rooms on their floors and the ways between them, worked out from the seed a cell at a
## time and the same every time. It is only a plan: LandRock cuts it out of the rock. Any thread may ask it.
##
## The live game's caves (data/cave_layouts.json) lie behind their mouths. From the last room of each a way goes down to a
## net under the whole land: on each of five levels a chamber in every 44 m cell, each joined to its neighbour toward the
## middle, so from any of them there is a way to every other. Some have a second way, so it is no tree to walk back down.
## A way leads to the next level in the middle cell and in about one of nine others. Where a way crosses a wider hollow
## under it, its floor stays as a bridge.

const CELL := 44.0
const CELLS := 10 ## chambers from the middle to each side
const LEVELS := 5
const LEVEL := 22.5 ## from one level's floors to the next one's
const TOP := -20.0 ## the highest floor of the first level: its roofs stay under Hearthfen's own ground
const STEEP := 0.5 ## metres down for each metre along
const SILL := 1.0 ## how far past a room's wall a way stays level, so two that leave it side by side have parted by then
const CLEAR := 4.8 ## how far apart two ways stay where one runs over the other
const EDGE := 462.0
const SCALE := 1.25 ## the live caves' rooms stand this much farther apart here, to leave room for the slopes between
const COVER := 3.5 ## rock wanted over a live cave's room

enum { OPEN, PILLAR, WAY, PLUG, SEAM }


class Room:
	extends RefCounted
	var at := Vector3.ZERO ## the middle of its floor
	var r := 5.0
	var cap := 5.0 ## how high its roof stands
	var lobes := Vector2.ZERO ## so that none is quite round
	var role := "chamber"
	var level := -1 ## which level of the net it is on; the live caves lie above them


class Shape:
	extends RefCounted
	var kind := OPEN
	var a := Vector3.ZERO ## for a piece of a way, its floor from here
	var b := Vector3.ZERO ## to here
	var turn_a := Vector2.ZERO ## which way the whole way runs at a, if another piece ends there: each keeps to its own side
	var turn_b := Vector2.ZERO
	var w := 1.0 ## a room's radius, or half a way's width
	var cap := 3.0
	var lobes := Vector2.ZERO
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
	var rooms: Array[Room] = []
	var ways: Array[PackedVector3Array] = []
	var last: Room ## where the way down begins
	var stopped := -1 ## the way that earth stops up
	var finds: Array[Dictionary] = [] ## {id, kind, at, loot, text}
	var spawns: Array[Dictionary] = [] ## {key, kind, at}


var world_seed: int
var live: Array[Live] = []
var _fixed: Array[Shape] = []
var _cells: Dictionary[Vector3i, Cell] = {}
var _downs: Dictionary[Vector3i, PackedVector3Array] = {}
var _lock := Mutex.new()


func _init(p_seed: int, land: CaveLand) -> void:
	world_seed = p_seed
	for m in land.mouths:
		live.append(_live(m, land))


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


static func in_net(at: Vector3i) -> bool:
	return absi(at.x) <= CELLS and absi(at.z) <= CELLS and at.y >= 0 and at.y < LEVELS


static func cell_of(where: Vector3) -> Vector3i:
	return Vector3i(clampi(roundi(where.x / CELL), -CELLS, CELLS), clampi(floori((TOP + 10.0 - where.y) / LEVEL), 0, LEVELS - 1), clampi(roundi(where.z / CELL), -CELLS, CELLS))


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
		for z in range(maxi(mid.y - 2, -CELLS), mini(mid.y + 2, CELLS) + 1):
			for x in range(maxi(mid.x - 2, -CELLS), mini(mid.x + 2, CELLS) + 1):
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
	r.lobes = Vector2(_dice(at, 8), _dice(at, 9)) * TAU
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
		_cut_way(c.ways[i], 1.5 + 1.0 * _dice(at, 34 + i), 2.9 + 1.2 * _dice(at, 37 + i), c.shapes)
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
## to come down gently. It keeps apart from itself, from the ways both rooms have, given from the room outward, and from
## `others`.
func _round(a: Room, b: Room, from_a: Array[PackedVector3Array], from_b: Array[PackedVector3Array], at: Vector3i, n: int,
		others := PackedVector3Array()) -> PackedVector3Array:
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
	for t: Array in tries:
		var low := 6.0
		var high := 90.0
		for i in 9:
			var arm := (low + high) / 2.0
			if _length(_swing(p, q, t[1], t[2], arm, 12)) < need:
				low = arm
			else:
				high = arm
		var pieces := maxi(4, roundi(_length(_swing(p, q, t[1], t[2], high, 24)) / 5.0))
		var way := graded(_swing(p, q, t[1], t[2], high, pieces), a, b)
		var free := _free(way, others, most)
		if free > most:
			most = free
			best = way
		if free >= CLEAR:
			break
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


## How far a way keeps from itself and from others where one would cut into the other's floor or roof; less than nothing
## outside the land. It stops as soon as it is no better than `enough`.
static func _free(way: PackedVector3Array, others: PackedVector3Array, enough: float) -> float:
	for p in way:
		if maxf(absf(p.x), absf(p.z)) > EDGE:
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

static func _shape(kind: int, a: Vector3, b: Vector3, w: float, cap: float) -> Shape:
	var s := Shape.new()
	s.kind = kind
	s.a = a
	s.b = b
	s.w = w
	s.cap = cap
	var wide := w * 1.2 + 1.2
	s.lo = a.min(b) - Vector3(wide, 1.2, wide)
	s.hi = a.max(b) + Vector3(wide, cap + 1.2, wide)
	return s


static func _cut_room(r: Room, into: Array[Shape]) -> void:
	var s := _shape(OPEN, r.at, r.at, r.r, r.cap)
	s.lobes = r.lobes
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

func _live(m: CaveLand.Mouth, land: CaveLand) -> Live:
	var plan: Dictionary = GameData.table("cave_layouts")[m.id]
	var out := Live.new()
	out.id = m.id
	out.mouth = m
	for row: Dictionary in plan.rooms:
		var r := Room.new()
		var p := m.place(row.x * SCALE, row.z * SCALE)
		r.at = Vector3(p.x, 0, p.y)
		r.r = row.r
		r.cap = row.cap
		r.lobes = Vector2(row.wall_phase[0], row.wall_phase[1])
		r.role = row.role
		out.rooms.append(r)
	var first := out.rooms[0]
	first.at.y = m.ground - 1.0
	first.cap = minf(first.cap, 4.3)
	# in from the grass
	var out_there := m.at - m.into * 6.0
	var sill := m.at
	out.ways.append(PackedVector3Array([Vector3(out_there.x, m.ground, out_there.y), Vector3(sill.x, m.ground, sill.y), first.at]))
	_cut_way(out.ways[0], 2.1, 3.4, _fixed)
	for t: Dictionary in plan.tunnels.slice(1):
		var line: Array[Vector2] = []
		for p: Array in t.pts:
			line.append(m.place(p[0] * SCALE, p[1] * SCALE))
		var a := _room_at(plan, out, t.pts[0])
		var b := _room_at(plan, out, t.pts[-1])
		if t.crawl:
			line[0] = Vector2(a.at.x, a.at.z)
			line[-1] = Vector2(b.at.x, b.at.z)
		_sink(a, b, line, land)
		var way := graded(line, a, b)
		out.ways.append(way)
		if t.crawl:
			# nobody was meant to find it: loose earth stops it up
			out.stopped = out.ways.size() - 1
			_cut_way(way, 1.25, 2.5, _fixed)
			var from := Vector2(a.at.x, a.at.z)
			var plug := from.move_toward(line[-1], a.r + 2.6)
			var s := _shape(PLUG, Vector3(plug.x, a.at.y + 1.0, plug.y), Vector3.ZERO, 2.2, 0.0)
			s.b = s.a
			s.lo = s.a - Vector3.ONE * 2.4
			s.hi = s.a + Vector3.ONE * 2.4
			_fixed.append(s)
		else:
			_cut_way(way, maxf(1.6, t.w), 3.1, _fixed)
			if out.last == null or not plan.rooms[out.rooms.find(b)].branch:
				out.last = b
	for r in out.rooms:
		_cut_room(r, _fixed)
	# down to the net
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
	out.ways.append(_round(out.last, room(best), taken, _level_ways(best), home, 60, around))
	_cut_way(out.ways[-1], 1.8, 3.2, _fixed)
	for s: Dictionary in plan.seams:
		if s.ore != "stone":
			var at := _spot(plan, out, s.x, s.z)
			var r: Room = at[1]
			# into the wall, at the height of a swing
			var way_out: Vector3 = (at[0] - r.at)
			var seam := _shape(SEAM, r.at + way_out.normalized() * (r.r + 0.3) + Vector3(0, 1.4, 0), Vector3.ZERO, 1.5, 0.0)
			seam.b = seam.a
			seam.lo = seam.a - Vector3.ONE * 2.2
			seam.hi = seam.a + Vector3.ONE * 2.2
			seam.ore = DeepRock.ORE.find_key(s.ore)
			_fixed.append(seam)
	for f: Dictionary in plan.finds:
		out.finds.append({"id": f.id, "kind": f.kind, "at": _spot(plan, out, f.x, f.z)[0], "loot": f.get("loot", []), "text": f.text})
	for s: Dictionary in plan.spawns:
		out.spawns.append({"key": s.key, "kind": s.kind, "at": _spot(plan, out, s.x, s.z)[0]})
	return out


## How deep the next room lies: under enough rock, but no deeper than the slope to it allows.
static func _sink(a: Room, b: Room, line: Array[Vector2], land: CaveLand) -> void:
	var run := _length(line) - a.r - b.r - 2.0 * SILL
	var ground := land.height(b.at.x, b.at.z)
	for i in 12:
		var p := Vector2(b.at.x, b.at.z) + Vector2.from_angle(TAU * i / 12.0) * b.r
		ground = minf(ground, land.height(p.x, p.y))
	b.at.y = clampf(minf(a.at.y - 1.0, ground - COVER - b.cap), a.at.y - STEEP * maxf(run, 2.0), a.at.y)
	b.cap = clampf(ground - COVER - b.at.y, 3.2, b.cap)


static func _room_at(plan: Dictionary, of: Live, p: Array) -> Room:
	return of.rooms[_nearest(plan, p[0], p[1])]


static func _nearest(plan: Dictionary, x: float, z: float) -> int:
	var best := 0
	var near_ := INF
	for i in plan.rooms.size():
		var row: Dictionary = plan.rooms[i]
		var d := Vector2(row.x, row.z).distance_to(Vector2(x, z)) / float(row.r)
		if d < near_:
			near_ = d
			best = i
	return best


## A place in the plan, as [where it is here, its room]: as far from the room's middle as it was.
static func _spot(plan: Dictionary, of: Live, x: float, z: float) -> Array:
	var i := _nearest(plan, x, z)
	var row: Dictionary = plan.rooms[i]
	var r := of.rooms[i]
	var off := of.mouth.place(x - row.x, z - row.z) - of.mouth.at
	var far := minf(off.length(), r.r - 0.9)
	off = off.normalized() * far
	return [r.at + Vector3(off.x, 0, off.y), r]
