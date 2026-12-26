extends Node
## The caves under the land: the same plan and rock from the same seed, a way from every chamber to every other, room to
## walk it, whole ground over it, digging from the grass, and a hero who goes in at one mouth and comes out at another.
## With a folder after `--` it also takes pictures (needs a screen or xvfb).

const SEEDS: Array[int] = [1, 4711, 90210]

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
	var land := CaveLand.new()
	for s in _seeds:
		plan(s, land)
	rock(land)
	for s in _seeds:
		walks(s, land)
	for f in DirAccess.get_files_at(SaveGame.folder):
		DirAccess.remove_absolute(SaveGame.folder.path_join(f))
	DirAccess.remove_absolute(SaveGame.folder)
	print("caves: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)


## Every chamber of the net can be walked to from every other, and all of it keeps its distance from the ground above.
func plan(world_seed: int, land: CaveLand) -> void:
	var t := Time.get_ticks_usec()
	var net := CaveNet.new(world_seed, land)
	var made := (Time.get_ticks_usec() - t) / 1000.0
	var again := CaveNet.new(world_seed, land)
	var joined: Dictionary[Vector3i, Vector3i] = {}
	var steepest := 0.0
	var ways := 0
	var downs := 0
	var highest := -INF
	var widest := 0.0
	t = Time.get_ticks_usec()
	for y in CaveNet.LEVELS:
		for z in range(-CaveNet.CELLS, CaveNet.CELLS + 1):
			for x in range(-CaveNet.CELLS, CaveNet.CELLS + 1):
				var at := Vector3i(x, y, z)
				var c := net.cell(at)
				if x != 0 or z != 0:
					joined[at] = net.toward(at)[0]
				ways += c.ways.size()
				downs += 1 if net.has_way_down(at) else 0
				widest = maxf(widest, maxf(maxf(absf(c.lo.x), absf(c.hi.x)), maxf(absf(c.lo.z), absf(c.hi.z))))
				if maxf(absf(c.room.at.x), absf(c.room.at.z)) < 110.0:
					for s in c.shapes:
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
	ok("seed %d: nothing leaves the land" % world_seed, widest < WildsShape.LIMIT - 2.0, widest)
	ok("seed %d: the net keeps under Hearthfen's own ground" % world_seed, highest < LandRock.LID * 0.5, highest)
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
			ok("%s: rock over the %s" % [l.id, r.role], over > (1.4 if r != l.rooms[0] else -9.0), over)
		var end := l.ways[-1][-1]
		var c := net.cell(CaveNet.cell_of(end))
		ok("%s leads down to the net" % l.id, c.room.at.distance_to(end) < 0.1 or _near_room(net, end), end)
	if world_seed == _seeds[0]:
		print("plan: %.1f ms to begin, %.0f ms for all %d chambers with %d ways, %d of them down" % [made, all, CaveNet.LEVELS * 441, ways, downs])


func _near_room(net: CaveNet, at: Vector3) -> bool:
	var home := CaveNet.cell_of(at)
	for z in range(home.z - 1, home.z + 2):
		for x in range(home.x - 1, home.x + 2):
			for y in CaveNet.LEVELS:
				var c := Vector3i(x, y, z)
				if CaveNet.in_net(c) and net.room(c).at.distance_to(at) < 0.1:
					return true
	return false


func _steep(w: PackedVector3Array) -> float:
	var most := 0.0
	for i in range(1, w.size()):
		var flat := Vector2(w[i].x - w[i - 1].x, w[i].z - w[i - 1].z).length()
		most = maxf(most, absf(w[i].y - w[i - 1].y) / maxf(flat, 0.01))
	return most


func rock(land: CaveLand) -> void:
	var a := LandRock.new(77, land)
	var b := LandRock.new(77, CaveLand.new())
	var c := LandRock.new(78, land)
	var differs := false
	var t := 0
	var n := 0
	var spots: Array[Vector3i] = [Vector3i(2, 0, -14), Vector3i(1, -1, -15), Vector3i(-13, 0, 3), Vector3i(0, -3, 0), Vector3i(9, -8, 20), Vector3i(-40, -14, 31), Vector3i(8, 1, -23)]
	for at in spots:
		var start := Time.get_ticks_usec()
		var g := a.grow(at)
		t += Time.get_ticks_usec() - start
		n += 1
		var h := b.grow(at)
		ok("one seed, one rock %s" % at, g.density == h.density and g.material == h.material and g.solid == h.solid)
		differs = differs or g.material != c.grow(at).material or g.density != c.grow(at).density
	ok("another seed, other rock", differs)
	print("rock: %.1f ms a chunk" % (t / 1000.0 / n))
	# the ground the rock ends at is the ground the land draws
	var f := LandField.new(land, 77)
	var worst := 0.0
	for i in 60:
		var p := Vector2(120.0 + i * 3.0, -200.0 + i * 5.0)
		var hits := f.top_of(p.x, p.y)
		worst = maxf(worst, absf(hits - _drawn(land, p.x, p.y)))
	ok("the rock ends where the land is drawn", worst < 0.12, worst)
	# under the village nothing is open, and no pick bites
	var open := 0
	for z in range(-10, 11, 2):
		for x in range(-10, 11, 2):
			for y: int in [-1, -2]:
				if y == -2 or (x > -7 and x < 7):
					var g := a.grow(Vector3i(x, y, z))
					for i in DeepRock.POINTS:
						if (y == -1 or i >> 8 > 5) and g.density[i] < DeepRock.SURFACE and g.material[i] < DeepRock.HELD_SKY:
							open += 1
	ok("Hearthfen stands on whole ground", open == 0, open)
	ok("which nobody digs", not f.dig(Vector3(30, -1, 30), 1.0, 9).changed)
	ok("and which says why", f.rock().held_by(Vector3(30, -1, 30)) != "")
	ok("but deep under it anybody may", f.dig(Vector3(30, -18, 30), 1.0, 9).changed)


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
			_walk(f, l.ways[i], "%d %s way %d" % [world_seed, l.id, i], i == l.stopped)
	var n := 0
	var cells: Array[Vector3i] = [Vector3i(0, 0, 0), Vector3i(1, 0, 0), Vector3i(-3, 1, 5), Vector3i(8, 2, -9), Vector3i(0, 3, 0), Vector3i(-10, 4, 10)]
	if "all" in OS.get_cmdline_user_args():
		for y in CaveNet.LEVELS:
			for z in range(-3, 4):
				for x in range(-3, 4):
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
		ok("%s is stopped up with earth" % what, blocked > 2 and blocked < steps, blocked)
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
