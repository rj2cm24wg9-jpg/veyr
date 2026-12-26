extends "res://tests/play_tests.gd"
## The streamed land: squares, seams, colliders, saves out in the hills, the governor, and how long it all takes.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/world/world_tests.tscn
## Exit code 0 only when every check held. The times are printed, never judged: this machine is not a console.

func near(got: float, want: float, give: float, what: String) -> void:
	check(absf(got - want) <= give, "%s: got %.3f, want %.3f within %.3f" % [what, got, want, give])


func times(what: String, of: Array[int]) -> void:
	var t := of.duplicate()
	t.sort()
	if t.is_empty():
		return
	print("BENCH %s: %d, middle %.2f ms, slowest 1 in 20 %.2f ms, worst %.2f ms" % [what, t.size(), t[t.size() / 2] / 1000.0, t[int(t.size() * 0.95)] / 1000.0, t[-1] / 1000.0])


func test_squares_cover_once() -> void:
	var shape := WildsShape.new()
	var r := RandomNumberGenerator.new()
	r.seed = 5
	for p: Vector2 in [Vector2.ZERO, Vector2(130, -40), Vector2(-225, -200)]:
		for preset: Dictionary in Settings.PRESETS.values():
			var got := TerrainLod.pick(shape, p, 1.6 / sqrt(preset.lod), preset.far)
			var wrong := 0
			for i in 300:
				var q: Vector2 = p + Vector2.from_angle(r.randf() * TAU) * r.randf() * (preset.far - 1.0)
				if not WildsShape.BOUNDS.has_point(q):
					continue
				var n := 0
				for k: Vector3i in got:
					if q.x >= k.x and q.y >= k.y and q.x < k.x + k.z and q.y < k.y + k.z:
						n += 1
				wrong += int(n != 1)
			check(wrong == 0, "%d points round %s not covered exactly once" % [wrong, p])
			check(got.size() <= 220, "too many squares: %d" % got.size())


func test_mesh() -> void:
	var shape := WildsShape.new()
	var a := TerrainMesher.arrays(shape, -128, -64, 32)
	var b := TerrainMesher.arrays(shape, -96, -64, 32)
	var n := TerrainMesher.CELLS + 1
	var gap := 0.0
	for j in n:
		gap = maxf(gap, absf(a[Mesh.ARRAY_VERTEX][j * n + n - 1].y - b[Mesh.ARRAY_VERTEX][j * n].y))
	check(gap == 0.0, "neighbours meet")
	var wrong := 0
	var at: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var order: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	for i in range(0, TerrainMesher.CELLS * TerrainMesher.CELLS * 6, 3):
		# clockwise is the front in Godot
		wrong += int((at[order[i + 2]] - at[order[i]]).cross(at[order[i + 1]] - at[order[i]]).y <= 0.0)
	check(wrong == 0, "every face looks up")
	check(TerrainMesher.arrays(shape, 128, 0, 32).is_empty(), "nothing past the land's edge")
	check(shape.trees(Vector2i(1, -2)) == WildsShape.new().trees(Vector2i(1, -2)), "the same trees each time")


## The land is the live game's: its heights at its own places (data/hearthfen_anchors.json), its trees, its water.
func test_the_land_is_the_live_games() -> void:
	var shape := WildsShape.new()
	var h := func(x: float, z: float) -> float: return shape.height(-x, -z)
	var spots: Dictionary = GameData.table("hearthfen_anchors").anchors
	near(h.call(0, 163.5), spots.castleDoor[1], 0.35, "Cookie's door is up its hill")
	near(h.call(103, 0), spots.gate[1], 0.4, "the ground at the Green Gate")
	near(h.call(40.77, 115.4), spots.shrine[1], 0.4, "and at the shrine")
	check(h.call(0, 192) > 15.0, "Cookie's hill: %.1f m" % h.call(0, 192))
	same(h.call(4, -12), 0.0, "the village is level")
	check(shape.water(-82, -40) > 0.9 and shape.water(18, -41) > 0.9 and shape.water(0, 0) == 0.0, "the river and the creek run where they do")
	check(shape.path(-1.5, 24) > 0.9 and shape.path(-100, 0) > 0.9 and shape.path(-60, -90) == 0.0, "and the roads")
	var w := Hearthfen.new()
	var under := func(x: float, z: float) -> StringName: return w.surface_at(-x, -z)
	same([under.call(5, 46), under.call(82, 0), under.call(-14.33, 37.8), under.call(100, 0), under.call(60, 90)], [&"wood", &"wood", &"stone", &"dirt", &"grass"], "a step sounds of planks, stones, road and grass")
	check(w.water_at(18, -41) > 0.9 and w.water_at(14.33, -37.8) <= 0.25, "the creek slows a step, and its ford does not")
	same(w.height_at(-60, -90), h.call(60, 90), "the world tells how high it is")
	var other := TerrainStream.new()
	w.wilds = other
	check(w.wilds == other and w.get_child_count() == 0, "and takes another land in its place before it is shown")
	w.wilds = null
	for n in w.nodes:
		n.free()
	w.free()
	var count := [0, 0, 0, 0, 0]
	for x in range(-8, 4):
		for z in range(-7, 3):
			for t: WildsShape.Stand in shape.stands(Vector2i(x, z)):
				count[t.kind] += 1
	var all: Array = GameData.table("over_land").trees
	check(count[WildsShape.GIANT] == 6 and count.min() > 5 and count.reduce(func(a: int, b: int) -> int: return a + b) > all.size() * 0.95, "its trees stand, but for the hill's, the ring's and the hearth stone's: %s of %d" % [count, all.size()])


## On foot, by the stick, from the village to each end of the land that can be reached: nothing invisible in the way, and
## nothing to fall through.
func test_the_roads_can_be_walked() -> void:
	var m := await start()
	m.boss.queue_free()
	Foes.clear()
	for f: Node in get_tree().get_nodes_in_group("foes"):
		f.queue_free()
	var p: VillageHero = m.player
	var paths: Dictionary = GameData.table("layout").layout
	# which road, how far it goes, and whether that is measured along x or z
	for road: Array in [["north to Cookie's door", paths.PATH_MAIN, 163.0, 1], ["east to the Green Gate", paths.PATH_EAST, 103.5, 0]]:
		var line: Array = road[1].filter(func(q: Array) -> bool: return q[road[3]] < road[2] and q[road[3]] > 8.0)
		m.set_down(m.world.ground(Vector2(line[0][0], line[0][1])) + Vector3(0, 0.1, 0), 0.0)
		await frames(5)
		var low := INF
		var far := 0
		for q: Array in line:
			if not await walk(m, GameData.from_web(q[0], q[1]), 1.2):
				break
			far += 1
			low = minf(low, p.global_position.y - m.world.wilds.shape.height(p.global_position.x, p.global_position.z))
		check(far == line.size(), "%s: got to %s" % [road[0], p.global_position * Vector3(-1, 1, -1)])
		check(low > -0.35, "%s, never under the ground: %.2f" % [road[0], low])
	await stop(m)


func test_governor() -> void:
	var g := DetailGovernor.new()
	for i in 600:
		g.feed(16.7, 16.667, false)
	check(g.step == 0, "a steady 60 changes nothing")
	g.feed(400.0, 16.667, false)
	for i in 60:
		g.feed(16.7, 16.667, false)
	check(g.step == 0, "nor does one hitch")
	for i in 600:
		g.feed(25.0, 16.667, true)
	check(g.step == 0, "the picture shrinks first")
	for i in 600:
		g.feed(25.0, 16.667, false)
	check(g.step == 2, "late frames lower it to the end")
	for i in 1000:
		g.feed(16.7, 16.667, false)
	check(g.step == 1, "calm brings one step back")
	for i in 120:
		g.feed(25.0, 16.667, false)
	check(g.step == 2, "and it goes again if that did not hold")
	for i in 1000:
		g.feed(16.7, 16.667, false)
	check(g.step == 2, "with a longer wait before the next try")


func test_walk_out_and_come_back_to_it() -> void:
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	var w := m.world.wilds
	var p: VillageHero = m.player
	var t := Time.get_ticks_usec()
	await w.settled
	print("BENCH first land: %d squares in %.0f ms" % [w.shown.size(), (Time.get_ticks_usec() - t) / 1000.0])
	# west along the foot of the forest at a run, through what was never made solid before and where no tree stands
	p.controls = false
	m.set_down(m.world.ground(Vector2(66, 82)) + Vector3(0, 0.1, 0), 0.0)
	await frames(5)
	var low := INF
	var worst := 0
	var way := (m.world.ground(Vector2(-86, 119)) - p.global_position) * Vector3(1, 0, 1)
	var from := p.global_position
	for i in 60 * 40:
		p.velocity = Vector2(way.x, way.z).normalized() * 8.0 / exp(-14.0 / 60.0) # what the hero makes of it with no stick is 8 m/s
		await get_tree().physics_frame
		low = minf(low, p.global_position.y - w.shape.height(p.global_position.x, p.global_position.z))
		worst = maxi(worst, w.solid.size())
		if p.global_position.distance_to(from) > 111.0:
			break
	check(p.global_position.distance_to(from) > 111.0, "as far as the end: %s" % (p.global_position * Vector3(-1, 1, -1)))
	check(low > -0.35, "never under the ground: %.2f" % low)
	check(worst <= 72, "few colliders: %d" % worst)
	check(w.made_on_the_spot <= 8, "threads were ahead of the walk: %d made on the spot" % w.made_on_the_spot)
	# a save made out here
	await frames(30)
	m.world.site.dig_at(GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y) + Vector3(12.5, 1.3, 0), 1.45, 9)
	var kept := m.snapshot()
	var at := p.global_position
	m.free()
	m = (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	m.restore(kept)
	await frames(60)
	check(m.player.global_position.distance_to(at) < 0.5, "stands where it was saved: %s, now %s" % [at, m.player.global_position])
	m.free()


func test_flight_benchmark() -> void:
	var w := TerrainStream.new()
	var eye := Node3D.new()
	add_child(eye)
	add_child(w)
	w.focus = eye
	eye.position = Vector3(-230, 0, -100)
	await w.settled
	var picks: Array[int] = []
	var frame: Array[int] = []
	var hard: Array[int] = []
	var most := 0
	for i in 680: # 340 m at 30 m/s: faster than any steed
		eye.position.x += 0.5
		var t := Time.get_ticks_usec()
		w._process(0.0)
		frame.append(Time.get_ticks_usec() - t)
		t = Time.get_ticks_usec()
		w.make_solid(eye.position)
		hard.append(Time.get_ticks_usec() - t)
		most = maxi(most, w.shown.size())
		OS.delay_usec(4000)
		if i % 8 == 0:
			await get_tree().process_frame
	for x in 40:
		var t := Time.get_ticks_usec()
		TerrainLod.pick(w.shape, Vector2(x * 8 - 230, -100), 1.6, 400.0)
		picks.append(Time.get_ticks_usec() - t)
	times("square worked out on a thread", w.mesh_usec)
	times("square put into the scene", w.place_usec)
	times("squares picked", picks)
	times("whole frame, drawing", frame)
	times("whole frame, colliders", hard)
	var tris := 0
	for n: MeshInstance3D in w.shown.values():
		if n.mesh:
			tris += (n.mesh as ArrayMesh).surface_get_array_index_len(0) / 3
	print("BENCH at most %d squares; %d land triangles before culling" % [most, tris])
	check(w.shown.size() > 20, "land is drawn")
	check(most <= 220, "a bounded number of squares: %d" % most)
	check(tris < 500000, "a bounded number of triangles: %d" % tris)
	w.free()
	eye.free()


## Joined pieces are the same pieces: as many triangles, in the same places and colours. What may move is not joined.
func test_still_pieces_are_joined() -> void:
	var root := Node3D.new()
	add_child(root)
	Kit.house(root, Vector3(4, 0, 6), Vector2(6, 4), 0.4, true)
	Kit.put(root, Kit.ball(0.5), Vector3(40, 1, 3), Kit.COPPER)
	Kit.put(root, Kit.box(Vector3(100, 1, 3)), Vector3.ZERO, Kit.MOSS)
	var who := Hearthfen.figure(root, Vector3(2, 0, 2), Kit.BONE)
	var before := _drawn(root)
	Still.join(root)
	var after := _drawn(root)
	check(before.tris == after.tris, "triangles: %d, then %d" % [before.tris, after.tris])
	check((before.box as AABB).is_equal_approx(after.box), "bounds: %s, then %s" % [before.box, after.box])
	check(who.get_child_count() == 3 and who.get_child(0) is MeshInstance3D, "a person stays whole")
	check(int(before.nodes) == 18 and int(after.nodes) == 7, "18 pieces become 7: %d, %d" % [before.nodes, after.nodes])
	var colours := {}
	for n in root.get_children():
		if n is MeshInstance3D and n.material_override == Still.plain():
			for c: Color in (n.mesh as ArrayMesh).surface_get_arrays(0)[Mesh.ARRAY_COLOR]:
				colours[c.to_html(false)] = true
	for c: Color in [Kit.STONE, Kit.BONE, Kit.TIMBER, Kit.THATCH]:
		check(colours.has(c.to_html(false)), "the colour %s is kept: %s" % [c.to_html(false), colours.keys()])
	root.free()
	var m := (load("res://scenes/main.tscn") as PackedScene).instantiate() as Main
	add_child(m)
	await frames(2)
	var own := 0
	for n in m.world.get_children():
		own += int(n is GeometryInstance3D)
	check(own <= 80, "the village is a few pieces: %d" % own)
	print("BENCH the village itself: %d things to draw" % own)
	m.free()


func _drawn(root: Node3D) -> Dictionary:
	var out := {"tris": 0, "nodes": 0, "box": AABB()}
	for n: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		out.nodes += 1
		out.tris += n.mesh.surface_get_arrays(0)[Mesh.ARRAY_INDEX].size() / 3
		var box := AABB()
		for p: Vector3 in n.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]:
			var q := n.global_transform * p
			box = AABB(q, Vector3.ZERO) if box == AABB() else box.expand(q)
		out.box = box if out.nodes == 1 else (out.box as AABB).merge(box)
	return out
