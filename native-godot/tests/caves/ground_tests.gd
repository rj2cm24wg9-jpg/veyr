extends Node3D
## Where the rock's own surface takes over from the land: never a moment with a hole in it, seen or stood on, no seam
## between the two, and a hole that is dug is a hole for whoever walks into it.
## With a folder after `--` it also takes pictures (needs a screen or xvfb).

var _checks := 0
var _failed := 0
var _shots := ""
const OpenLand := preload("res://tests/caves/open_land.gd")

var land := CaveLand.new(OpenLand.new(), OpenLand.WIDE)
var stream: LandStream
var site: LandSite
var focus := Node3D.new()
var camera := Camera3D.new()


func ok(what: String, good: bool, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL ", what, "  ", seen)


func _ready() -> void:
	Main.saving = false
	SaveGame.folder = "user://test_ground_%d" % OS.get_process_id()
	await get_tree().process_frame
	Settings.file = SaveGame.folder.path_join("settings.json") # never the player's own
	DirAccess.make_dir_recursive_absolute(SaveGame.folder)
	Settings.put("preset", "performance") # Series S and Low: the budget to keep
	for a in OS.get_cmdline_user_args():
		if a.is_absolute_path():
			_shots = a
			DirAccess.make_dir_recursive_absolute(a)
	RenderingServer.render_loop_enabled = false # nothing is drawn but the pictures: without a graphics card that takes minutes
	add_child(PaintedDusk.new())
	add_child(focus)
	add_child(camera)
	camera.current = true
	camera.far = 260.0
	stream = LandStream.new(land)
	stream.governed = false
	add_child(stream)
	site = LandSite.new(LandField.new(land, 4711), stream)
	add_child(site)
	await mouth()
	await pit()
	await away()
	for f in DirAccess.get_files_at(SaveGame.folder):
		DirAccess.remove_absolute(SaveGame.folder.path_join(f))
	DirAccess.remove_absolute(SaveGame.folder)
	print("ground: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)


## One frame of play. Headless ones take no time at all, and the threads need some.
func _step() -> void:
	OS.delay_msec(4)
	site.follow(focus.global_position)
	await get_tree().physics_frame


func shot(what: String, from: Vector3, to: Vector3) -> void:
	if _shots == "":
		return
	camera.look_at_from_position(from, to)
	RenderingServer.render_loop_enabled = true
	for i in 6:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_shots.path_join(what + ".png"))
	RenderingServer.render_loop_enabled = false


## How high the ground is where a body would come to rest, or -INF.
func _stood(x: float, z: float) -> float:
	var q := PhysicsRayQueryParameters3D.create(Vector3(x, 90, z), Vector3(x, -60, z), 3)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	return hit.position.y if hit else -INF


## How high the ground is that is drawn, or -INF. Trees do not count.
func _seen(x: float, z: float) -> float:
	var best := -INF
	for n: Node3D in stream.shown.values():
		best = maxf(best, _pierce(n, x, z))
	for b: Variant in site._shown.values():
		if b:
			for what: String in ["View", "Skin"]:
				if (b as Node).has_node(what):
					best = maxf(best, _pierce((b as Node).get_node(what), x, z))
	return best


## The height of the land's own mesh, which is flat between its points.
func _land_at(x: float, z: float) -> float:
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


var _hard: Dictionary = {} ## Mesh -> TriangleMesh

func _pierce(n: MeshInstance3D, x: float, z: float) -> float:
	if n.mesh == null or not n.is_visible_in_tree():
		return -INF
	var box := n.global_transform * n.mesh.get_aabb()
	if x < box.position.x or x > box.end.x or z < box.position.z or z > box.end.z:
		return -INF
	if not _hard.has(n.mesh):
		_hard[n.mesh] = n.mesh.generate_triangle_mesh()
	var from := n.global_transform.affine_inverse() * Vector3(x, 90, z)
	var hit := (_hard[n.mesh] as TriangleMesh).intersect_ray(from, Vector3.DOWN)
	return n.to_global(hit.position).y if hit else -INF


## From far off to right before a mouth: the ground is there all the time.
func mouth() -> void:
	var m := land.mouths[0]
	var at := Vector3(m.at.x, m.ground, m.at.y) - Vector3(m.into.x, 0, m.into.y) * 8.0
	focus.global_position = at
	stream.focus = focus
	var spots: Array[Vector2] = []
	for k: Vector2i in land.opens:
		if (Vector2(k) * 8.0 + Vector2.ONE * 4.0).distance_to(m.at) < 40.0:
			for o: Vector2 in [Vector2(0.1, 0.2), Vector2(3.9, 4.1), Vector2(7.85, 7.9), Vector2(7.2, 0.6)]:
				var p := Vector2(k) * 8.0 + o
				if not _in_mouth(m, p): # there one looks in under the ground, and there is none
					spots.append(p)
	var worst := 0.0
	var where := Vector2.ZERO
	var frames := 0
	var gap := ""
	while frames < 1500 and not (stream.is_settled and spots.all(func(p: Vector2) -> bool: return site.is_seen(CaveLand.column(p.x, p.y)))):
		await _step()
		frames += 1
		if not stream.is_settled and stream.shown.is_empty():
			continue
		for p in spots:
			var high := _land_at(p.x, p.y)
			var s := _seen(p.x, p.y)
			if absf(s - high) > worst:
				worst = absf(s - high)
				where = p
			if s == -INF and gap == "":
				gap = "%s in frame %d" % [p, frames]
	ok("the mound is handed over", spots.all(func(p: Vector2) -> bool: return site.is_seen(CaveLand.column(p.x, p.y))), "%d frames, %d columns asked for" % [frames, site._left_out.size()])
	ok("and there is always ground to see", gap == "", gap)
	print("handed over after %d frames; seen ground at most %.2f m from the land's own, at %s" % [frames, worst, where])
	# the two surfaces are one: along a line over the border of what the rock draws, no step in what is seen or stood on
	for i in 30:
		await _step()
	var step := 0.0
	var apart := 0.0
	for i in 400:
		# never right on the line where two chunks meet: a ray has no width and slips between them there
		var p := m.place(-29.987 + i * 0.15, -2.513)
		var s := _seen(p.x, p.y)
		var c := _stood(p.x, p.y)
		step = maxf(step, absf(s - _land_at(p.x, p.y)))
		if absf(s - c) > apart:
			apart = absf(s - c)
			where = p
	ok("what is seen across the seam is the land's own ground", step < 0.3, step)
	ok("and what is stood on is what is seen", apart < 0.3, "%s at %s" % [apart, where])
	# the way in is open
	var q := PhysicsRayQueryParameters3D.create(at + Vector3(0, 1.6, 0), at + Vector3(m.into.x * 14.0, -0.6, m.into.y * 14.0), 3)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	ok("one walks in at the mouth", hit.is_empty() or hit.position.distance_to(q.from) > 11.0, hit)
	var into := Vector3(m.into.x, 0, m.into.y)
	var side := Vector3(m.aside.x, 0, m.aside.y)
	await shot("mouth", at - into * 1.0 + side * 1.0 + Vector3(0, 2.4, 0), at + into * 9.0 + Vector3(0, 1.4, 0))
	await shot("mouth-far", at - into * 12.0 - side * 9.0 + Vector3(0, 5.0, 0), at + into * 10.0 + Vector3(0, 1.6, 0))
	await shot("mouth-above", at - into * 2.0 + side * 15.0 + Vector3(0, 15.0, 0), at + into * 12.0)


## Where the way in breaks the front of the mound.
func _in_mouth(m: CaveLand.Mouth, p: Vector2) -> bool:
	return absf((p - m.at).dot(m.aside)) < 4.0 and absf((p - m.at).dot(m.into)) < 3.5


## Digging down from the grass, far from any cave.
func pit() -> void:
	var at := Vector3(-152.3, 0, 20.4)
	at.y = land.height(at.x, at.z)
	focus.global_position = at + Vector3(0, 0.5, 0)
	for i in 900:
		await _step()
		if stream.is_settled and site._tasks.is_empty() and site._plan.is_empty():
			break
	var k := CaveLand.column(at.x, at.z)
	ok("the ground is whole before", absf(_stood(at.x, at.z) - at.y) < 0.2 and not site.is_seen(k), _stood(at.x, at.z) - at.y)
	var first := site.dig_at(at + Vector3(0, -0.3, 0), 0.95, 3)
	ok("the grass gives", first.changed, first)
	var frames := 0
	var gap := ""
	while frames < 600 and not site.is_seen(k):
		await _step()
		frames += 1
		var s := _seen(at.x, at.z)
		if s == -INF and gap == "":
			gap = "frame %d" % frames
	ok("the hole is there to be seen", site.is_seen(k), site._left_out)
	ok("with ground to see all the while", gap == "", gap)
	print("a first hole in the grass shows after %d frames" % frames)
	for i in 5:
		for o: Vector3 in [Vector3.ZERO, Vector3(0.7, 0, 0), Vector3(-0.7, 0, 0.3), Vector3(0, 0, -0.8)]:
			site.dig_at(at + o + Vector3(0, -0.6 - i * 0.7, 0), 0.95, 3)
		await _step()
	for i in 240:
		await _step()
	var low := _stood(at.x, at.z)
	ok("a pit is a pit to whoever steps in", low < at.y - 3.0, low - at.y)
	ok("and looks as deep as it is", absf(_seen(at.x, at.z) - low) < 0.05, _seen(at.x, at.z) - low)
	# nothing is in the way over any open point
	var barred := 0
	var open := 0
	for c: Vector3i in site.field.edits:
		for i: int in site.field.edits[c]:
			if int(site.field.edits[c][i]) & 255 > 30:
				continue
			var p := Vector3(c * 16 + Vector3i(i & 15, i >> 8, (i >> 4) & 15)) * 0.5
			if absf(land.height(p.x, p.z) - p.y) < 0.6:
				open += 1
				if _stood(p.x, p.z) > p.y + 0.1:
					barred += 1
	ok("no ground is left hanging over it", barred == 0 and open > 3, "%d of %d" % [barred, open])
	await shot("pit", at + Vector3(4.5, 4.2, 3.0), at + Vector3(0, -1.0, 0))
	await shot("pit-far", at + Vector3(16, 9, 12), at)


## Walking off and back: the ground is given back to the land and taken again, and never missing.
func away() -> void:
	var at := Vector3(-152.3, 0, 20.4)
	at.y = land.height(at.x, at.z)
	var k := CaveLand.column(at.x, at.z)
	var gap := ""
	var lost := false
	var frames := 0
	for leg: Array in [[Vector3(150, 0, -40), 160], [Vector3(-150, 0, 40), 160]]:
		for i in int(leg[1]):
			focus.global_position += (leg[0] as Vector3) / float(leg[1])
			focus.global_position.y = land.height(focus.global_position.x, focus.global_position.z) + 0.5
			for j in 3:
				await _step()
				frames += 1
			if i % 4 == 0 and _seen(at.x, at.z) == -INF and gap == "":
				gap = "leg %s step %d" % [leg[0], i]
			lost = lost or not site.is_seen(k)
		for i in 600: # a slow machine is still making the land one has come to
			if stream.is_settled:
				break
			await _step()
		lost = lost or not site.is_seen(k)
	# the pit lies in more columns than the one under its middle, and each opens when its own rock is drawn
	var pit_columns: Array = site.of_land().broken.keys()
	# come back at 19 m/s, the pit can be there to stand in some frames before it is drawn; never is there nothing
	var held := true
	for i in 600:
		await _step()
		held = held and _stood(at.x, at.z) >= at.y - 4.5
		if stream.is_settled and pit_columns.all(site.is_seen):
			break
	ok("the pit was let go of from afar", lost)
	ok("and is back when one is, every column of it", pit_columns.size() > 1 and pit_columns.all(site.is_seen), pit_columns)
	ok("with something to stand on in every frame of it", held)
	var off := absf(_seen(at.x, at.z) - _stood(at.x, at.z))
	ok("and in the end what is stood on is what is seen", off < 0.05, off)
	ok("with ground to see all the while", gap == "", gap)
	ok("a pit is still a pit", _stood(at.x, at.z) < at.y - 3.0, _stood(at.x, at.z) - at.y)
	print("%d frames there and back; dearest hand-over %.1f ms" % [frames, site.worst_apply_ms])
