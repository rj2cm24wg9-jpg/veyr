extends Node
## The caves under the land: the same plan and rock from the same seed, a way from every chamber to every other, room to
## walk it, whole ground over it, digging from the grass, and a hero who goes in at one mouth and comes out at another.
## With a folder after `--` it also takes pictures (needs a screen or xvfb).

const SEEDS: Array[int] = [1, 4711, 90210]
const OpenLand := preload("res://tests/caves/open_land.gd")

var _seeds := SEEDS ## `-- seeds=7,8 all` asks about others, and about many more ways
var _checks := 0
var _failed := 0


func ok(what: String, good: bool, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL ", what, "  ", seen)


func _ready() -> void:
	Main.saving = false
	SaveGame.folder = "user://test_caves_%d" % OS.get_process_id()
	await get_tree().process_frame
	Settings.file = SaveGame.folder.path_join("settings.json") # never the player's own
	DirAccess.make_dir_recursive_absolute(SaveGame.folder)
	Settings.put("preset", "performance") # Series S and Low: the budget to keep
	for a in OS.get_cmdline_user_args():
		if a.begins_with("seeds="):
			_seeds.assign(Array(a.trim_prefix("seeds=").split(",")).map(func(n: String) -> int: return int(n)))
	var land := CaveLand.new(OpenLand.new(), OpenLand.WIDE)
	places(land)
	for s in _seeds:
		plan(s, land)
	rock(land)
	kept(land)
	for s in _seeds:
		walks(s, land)
	for f in DirAccess.get_files_at(SaveGame.folder):
		DirAccess.remove_absolute(SaveGame.folder.path_join(f))
	DirAccess.remove_absolute(SaveGame.folder)
	print("caves: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)


## The caves are the live game's: its doors, its rooms and all that lies in them, each where it is there from the door.
func places(land: CaveLand) -> void:
	var net := CaveNet.new(1, land, LandHolds.new(CaveLand.MOUND))
	var rows: Dictionary = GameData.table("caves")
	ok("three caves lead down from this land", land.mouths.size() == 3 and net.live.size() == 3, land.mouths.size())
	for l in net.live:
		var c: Dictionary = rows[l.id]
		var door := GameData.from_web(c.x, c.z)
		ok("%s opens where it always did" % l.id, l.mouth.at.distance_to(Vector2(door.x, door.z)) < 0.01, l.mouth.at)
		var into := GameData.from_web(sin(c.yaw), cos(c.yaw))
		ok("%s: and faces the same way" % l.id, l.mouth.into.distance_to(Vector2(into.x, into.z)) < 0.01)
		var plan_: Dictionary = GameData.table("cave_layouts")[l.id]
		ok("%s: every room is there" % l.id, l.rooms.size() == plan_.rooms.size())
		var worst := 0.0
		for i in l.rooms.size():
			for k in i:
				var there := Vector2(plan_.rooms[i].x, plan_.rooms[i].z).distance_to(Vector2(plan_.rooms[k].x, plan_.rooms[k].z))
				worst = maxf(worst, absf(there - Vector2(l.rooms[i].at.x, l.rooms[i].at.z).distance_to(Vector2(l.rooms[k].at.x, l.rooms[k].at.z))))
			ok("%s: %s keeps its size" % [l.id, plan_.rooms[i].name], l.rooms[i].r == float(plan_.rooms[i].r) and l.rooms[i].cap > float(plan_.rooms[i].cap) - 1.0, l.rooms[i].cap)
			ok("%s: %s lies in this land" % [l.id, plan_.rooms[i].name], land.bounds.grow(-6.0 - l.rooms[i].r).has_point(Vector2(l.rooms[i].at.x, l.rooms[i].at.z)))
		ok("%s: as far apart as they were" % l.id, worst < 0.01, worst)
		ok("%s: its hoard, its stones and its creatures" % l.id, l.finds.size() == plan_.finds.size() and l.spawns.size() == plan_.spawns.size())


## Every chamber of the net can be walked to from every other, and all of it keeps its distance from the ground above.
func plan(world_seed: int, land: CaveLand) -> void:
	var t := Time.get_ticks_usec()
	var holds := LandHolds.new(CaveLand.MOUND)
	var net := CaveNet.new(world_seed, land, holds)
	var made := (Time.get_ticks_usec() - t) / 1000.0
	var again := CaveNet.new(world_seed, land, holds)
	var joined: Dictionary[Vector3i, Vector3i] = {}
	var steepest := 0.0
	var ways := 0
	var downs := 0
	var highest := -INF
	var widest := -INF
	t = Time.get_ticks_usec()
	for y in CaveNet.LEVELS:
		for z in range(net.cells.position.y, net.cells.end.y):
			for x in range(net.cells.position.x, net.cells.end.x):
				var at := Vector3i(x, y, z)
				var c := net.cell(at)
				if x != 0 or z != 0:
					joined[at] = net.toward(at)[0]
				ways += c.ways.size()
				downs += 1 if net.has_way_down(at) else 0
				for s in c.shapes:
					widest = maxf(widest, maxf(maxf(land.bounds.position.x - s.lo.x, s.hi.x - land.bounds.end.x), maxf(land.bounds.position.y - s.lo.z, s.hi.z - land.bounds.end.y)))
					if s.kind != CaveNet.PILLAR:
						highest = maxf(highest, maxf(s.a.y, s.b.y) + s.cap)
				for w in c.ways:
					steepest = maxf(steepest, _steep(w))
	var all := (Time.get_ticks_usec() - t) / 1000.0
	# each step goes nearer the middle, so it ends there; and the middle has a way down on every level
	var lost := joined.keys().filter(func(at: Vector3i) -> bool:
		var n := 0
		while joined.has(at) and n < 100:
			at = joined[at]
			n += 1
		return at.x != 0 or at.z != 0)
	ok("seed %d: every chamber is joined to the middle one" % world_seed, lost.is_empty(), lost.size())
	for y in CaveNet.LEVELS - 1:
		ok("seed %d: a way leads down from level %d" % [world_seed, y], net.has_way_down(Vector3i(0, y, 0)))
	ok("seed %d: no way is too steep" % world_seed, steepest <= 0.62, steepest)
	ok("seed %d: nothing leaves the land" % world_seed, widest < -2.0, widest)
	ok("seed %d: the net keeps under every footing" % world_seed, highest < -11.0, highest)
	for i in net.live.size():
		var l := net.live[i]
		var last := l.last
		ok("%s goes the same way twice" % l.id, last.at == again.live[i].last.at and l.ways[-1] == again.live[i].ways[-1])
		for w in l.ways:
			ok("%s: no way too steep" % l.id, _steep(w) <= 0.62, _steep(w))
		for r in l.rooms:
			var over := INF
			for k in 24:
				var p := Vector2(r.at.x, r.at.z) + Vector2.from_angle(TAU * k / 24.0) * r.r
				over = minf(over, land.height(p.x, p.y))
			over -= r.at.y + r.cap
			ok("%s: rock over the %s" % [l.id, r.role], over > 1.4, over)
		for k in l.own:
			var thin := INF
			for j in range(1, l.ways[k].size()):
				for n in 8:
					var p := l.ways[k][j - 1].lerp(l.ways[k][j], n / 8.0)
					if (Vector2(p.x, p.z) - l.mouth.at).dot(l.mouth.into) > 1.2 or k > 0:
						thin = minf(thin, land.height(p.x, p.z) - p.y - CaveNet.roof(2.0, CaveNet.BURROW if k == 0 else CaveNet.HEADROOM))
			ok("%s: rock over way %d" % [l.id, k], thin > 1.0, thin)
		for other in net.live.slice(0, i):
			var near_ := INF
			for r in l.rooms:
				for o in other.rooms:
					near_ = minf(near_, Vector2(r.at.x - o.at.x, r.at.z - o.at.z).length() - 1.2 * (r.r + o.r))
			ok("%s keeps apart from %s" % [l.id, other.id], near_ > 10.0, near_)
		var end := l.ways[-1][-1]
		var c := net.cell(net.cell_of(end))
		ok("%s leads down to the net" % l.id, c.room.at.distance_to(end) < 0.1 or _near_room(net, end), end)
	if world_seed == _seeds[0]:
		print("plan: %.1f ms to begin, %.0f ms for all %d chambers with %d ways, %d of them down" % [made, all, CaveNet.LEVELS * net.cells.get_area(), ways, downs])


func _near_room(net: CaveNet, at: Vector3) -> bool:
	var home := net.cell_of(at)
	for z in range(home.z - 1, home.z + 2):
		for x in range(home.x - 1, home.x + 2):
			for y in CaveNet.LEVELS:
				var c := Vector3i(x, y, z)
				if net.in_net(c) and net.room(c).at.distance_to(at) < 0.1:
					return true
	return false


func _steep(w: PackedVector3Array) -> float:
	var most := 0.0
	for i in range(1, w.size()):
		var flat := Vector2(w[i].x - w[i - 1].x, w[i].z - w[i - 1].z).length()
		most = maxf(most, absf(w[i].y - w[i - 1].y) / maxf(flat, 0.01))
	return most


func rock(land: CaveLand) -> void:
	var holds := LandHolds.new(CaveLand.MOUND)
	var a := LandRock.new(77, land, holds)
	var b := LandRock.new(77, CaveLand.new(OpenLand.new(), OpenLand.WIDE), LandHolds.new(CaveLand.MOUND))
	var c := LandRock.new(78, land, holds)
	var differs := false
	var t := 0
	var n := 0
	var spots: Array[Vector3i] = [Vector3i(0, -3, 0), Vector3i(9, -8, 6), Vector3i(-20, -14, -21)]
	for l in a.net.live:
		for r in l.rooms.slice(0, 2):
			spots.append(DeepRock.chunk_of(Vector3i((r.at / DeepRock.CELL).floor())))
		spots.append(DeepRock.chunk_of(Vector3i((Vector3(l.mouth.at.x, l.mouth.ground, l.mouth.at.y) / DeepRock.CELL).floor())))
	for at in spots:
		var start := Time.get_ticks_usec()
		var g := a.grow(at)
		t += Time.get_ticks_usec() - start
		n += 1
		var h := b.grow(at)
		ok("one seed, one rock %s" % at, g.density == h.density and g.material == h.material and g.solid == h.solid)
		var other := c.grow(at)
		differs = differs or g.material != other.material or g.density != other.density
	ok("another seed, other rock", differs)
	print("rock: %.1f ms a chunk" % (t / 1000.0 / n))
	# the ground the rock ends at is the ground the land draws
	var f := LandField.new(land, 77, holds)
	var worst := 0.0
	for i in 60:
		var p := Vector2(-200.0 + i * 5.0, -180.0 + i * 4.0)
		var hits := f.top_of(p.x, p.y)
		worst = maxf(worst, absf(hits - _drawn(land, p.x, p.y)))
	ok("the rock ends where the land is drawn", worst < 0.12, worst)


## The ground nobody may break, in the live game's words; right beside it and under it anybody may.
func kept(land: CaveLand) -> void:
	var f := LandField.new(land, 77)
	var at := func(x: float, z: float, down: float) -> Vector3:
		var p := GameData.from_web(x, z)
		return Vector3(p.x, land.height(p.x, p.z) - down, p.z)
	for row: Array in [
		[Vector2(4, 4), 0.3, LandHolds.VILLAGE], [Vector2(-20, -8), 6.0, LandHolds.VILLAGE], [Vector2(4, 4), 14.0, ""],
		[Vector2(0, 192), 0.3, LandHolds.CASTLE], [Vector2(0, 192), 60.0, LandHolds.CASTLE], [Vector2(40, 114), 40.0, LandHolds.PLACE],
		[Vector2(106, 60), 30.0, LandHolds.GATE], [Vector2(16, -43), 0.3, LandHolds.PLOT], [Vector2(-60, 38), 0.3, LandHolds.WATER],
		[Vector2(82, 80), 2.0, LandHolds.WATER], [Vector2(-18, 52), 1.0, LandHolds.PLACE],
		[Vector2(-22, 51), 0.3, "The cave's mouth rests on this ground."], [Vector2(-11, 53), 0.3, "A campfire stands on this ground."], [Vector2(59, 23), 1.0, "This seam grows back. Dig beside it."],
		[Vector2(59, 23), 6.0, ""], [Vector2(-90, 90), 0.3, ""], [Vector2(-90, 90), 50.0, ""], [Vector2(-111, 90), 3.0, LandHolds.LAND_ENDS],
	]:
		var p: Vector3 = at.call(row[0].x, row[0].y, row[1])
		var r := f.dig(p, 1.0, 9)
		if row[2] == "":
			ok("anybody may dig at %s, %.1f m down" % [row[0], row[1]], r.changed or f.density_at(Vector3i((p / DeepRock.CELL).round())) < DeepRock.SURFACE, r.why)
		else:
			ok("nobody digs at %s, %.1f m down" % [row[0], row[1]], not r.changed and r.why == row[2], [r.changed, r.why])
			ok("and nobody builds there", f.source.is_held(Vector3i((p / DeepRock.CELL).round())))
	# a tree keeps its roots and no more
	var tree := Vector4.ZERO
	for z in range(-6, 2):
		for x in range(-7, 3):
			for t in land.trees(Vector2i(x, z)):
				if tree == Vector4.ZERO and f.holds.deep(Vector2(t.x, t.z)) == 0.0 and f.holds.deep(Vector2(t.x + 4.0, t.z)) == 0.0:
					tree = t
	ok("a tree stands on free ground", tree != Vector4.ZERO)
	ok("old roots hold it", f.dig(Vector3(tree.x, tree.y - 0.4, tree.z), 0.6, 9).why == f.holds.roots)
	ok("but not what is beside it", f.dig(Vector3(tree.x + 4.0, land.height(tree.x + 4.0, tree.z) - 0.4, tree.z), 0.6, 9).changed)
	# a cave behind an ore wall takes no pick that the wall would not take
	var hollow: CaveNet.Live = f.rock().net.live.filter(func(l: CaveNet.Live) -> bool: return l.id == "cave_mosshollow")[0]
	var wall: Dictionary = GameData.rows("veins").filter(func(v: Dictionary) -> bool: return v.id == "v_over_mosshollow")[0]
	ok("its wall stands from the start", f.walls.get("cave_mosshollow") == wall, f.walls)
	var side := hollow.rooms[1].at + Vector3(hollow.rooms[1].r * 1.2 + 1.5, 1.0, 0)
	ok("no Stone Pick gets round Moss Hollow's wall", f.dig(side, 1.0, 2).why == "Your pick skates off it. This wall wants a Copper Pick or better.", f.dig(side, 1.0, 2).why)
	ok("a Copper Pick does", f.dig(side, 1.0, 3).changed)
	f.break_wall("cave_mosshollow")
	ok("and any pick, once it is broken", f.dig(side + Vector3(0, 0, 1.5), 1.0, 2).changed)
	f.shut[1] = "Not yet."
	ok("a layer that is shut says so", f.dig(Vector3(0, -33, 40), 1.0, 9).why == "Not yet.")


## The height of the land's own mesh, which is flat between its points.
func _drawn(land: CaveLand, x: float, z: float) -> float:
	var i := floorf(x)
	var j := floorf(z)
	var u := x - i
	var v := z - j
	var a := land.height(i, j)
	var b := land.height(i + 1, j + 1)
	if u > v:
		var c := land.height(i + 1, j)
		return a + (c - a) * u + (b - c) * v
	var d := land.height(i, j + 1)
	return a + (d - a) * v + (b - d) * u


## Along the middle of every way of the live caves, and of a sample of the net, a hero has room to walk.
func walks(world_seed: int, land: CaveLand) -> void:
	var f := LandField.new(land, world_seed)
	var net := f.rock().net
	for l in net.live:
		for i in l.ways.size():
			# from below Moss Hollow is shut by ore
			_walk(f, l.ways[i], "%d %s way %d" % [world_seed, l.id, i], l.id == "cave_mosshollow" and i == l.ways.size() - 1)
	var n := 0
	var cells: Array[Vector3i] = [Vector3i(0, 0, 0), Vector3i(1, 0, 0), Vector3i(-3, 1, 1), Vector3i(-4, 2, -4), Vector3i(0, 3, 0), Vector3i(1, 4, -2)]
	if "all" in OS.get_cmdline_user_args():
		for y in CaveNet.LEVELS:
			for z in range(net.cells.position.y, net.cells.end.y):
				for x in range(net.cells.position.x, net.cells.end.x):
					cells.append(Vector3i(x, y, z))
	for at in cells:
		for w in net.cell(at).ways:
			_walk(f, w, "%d net %s way %d" % [world_seed, at, n], false)
			n += 1


func _walk(f: LandField, w: PackedVector3Array, what: String, stopped: bool) -> void:
	var blocked := 0
	var steps := 0
	var tight := Vector3.ZERO
	var last := INF
	var jump := 0.0
	for i in range(1, w.size()):
		var long := w[i].distance_to(w[i - 1])
		for k in ceili(long / 0.5):
			var at := w[i - 1].lerp(w[i], k * 0.5 / long)
			steps += 1
			# the floor within reach of a step, then room for a body on it
			var foot := f.floor_at(at + Vector3(0, 0.9, 0))
			if last != INF:
				jump = maxf(jump, absf(foot - last))
			last = foot
			if foot > at.y + 0.8 or foot < at.y - 0.8 or not _fits(f, Vector3(at.x, foot, at.z)):
				blocked += 1
				tight = at
	if stopped:
		ok("%s is shut by ore" % what, blocked > 2 and blocked < steps, blocked)
	else:
		ok("%s: a hero can walk all of it" % what, blocked == 0, "%d of %d steps blocked, one at %s" % [blocked, steps, tight])
		ok("%s: no step is too high" % what, jump < 0.62, jump)


## A body 0.9 m wide and 1.8 m high.
func _fits(f: LandField, foot: Vector3) -> bool:
	for y: float in [0.6, 1.1, 1.8]:
		for a in 8:
			var p := foot + Vector3(cos(TAU * a / 8.0) * 0.45, y, sin(TAU * a / 8.0) * 0.45)
			if f.solid_at(p):
				return false
	return true
