extends "res://tests/play_tests.gd"
## How the land looks, as far as a machine without a screen can tell: every shape is there and within its limit, walls are
## where they were and something is drawn on each, trees and grass show the detail their distance asks for, and nothing
## new stands in anybody's way.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/look/look_tests.tscn

## x, z, width, depth, turn on the browser game's map: the houses' walls as they have always been.
const HOUSES := [
	[-12, -13, 6.2, 4.6, PI / 2 + 0.25], [-11.5, 10, 7, 5, PI / 2 - 0.08], [-18.5, -1, 5.4, 4.4, PI / 2 + 0.15],
	[-19, 16.5, 6, 4.6, PI / 2 + 0.55], [14.5, -7, 6, 4.8, -PI / 2 - 0.12], [20.5, 7.5, 5.2, 4.4, -PI / 2 + 0.3],
	[12, 19.5, 5.6, 4.4, PI + 0.2], [-8.5, 23, 4.2, 3.8, PI - 0.4],
]


func test_shapes_keep_to_their_limits() -> void:
	var trees := Look.shapes("trees")
	for kind: String in Woods.KINDS:
		for shape: String in Woods.KINDS[kind]:
			var before := 4001
			for d in 3:
				var name_ := "%s_%d" % [shape, d]
				check(trees.has(name_), name_ + " is missing")
				var n := _tris(trees.get(name_))
				check(n > 40 and n < before, "%s has %d triangles, the finer one %d" % [name_, n, before])
				before = int(n * 0.6)
	for i in 8:
		var near := _tris(Look.mesh("beds", "bed_%d_0" % i))
		check(near < 3000 and _tris(Look.mesh("beds", "bed_%d_1" % i)) < near * 0.5, "bed %d: %d triangles" % [i, near])
	var all := 0
	for k: String in Look.shapes("village"):
		var m := Look.mesh("village", k)
		all += _tris(m)
		check(m.get_surface_count() == 1, k + " is one draw")
		check(m.surface_get_arrays(0)[Mesh.ARRAY_TEX_UV2] != null, k + " says what it is made of")
	check(all < 90000, "the whole village: %d triangles" % all)


func test_walls_stand_where_they_did() -> void:
	var w := await _village()
	var drawn := _points(w)
	for h: Array in HOUSES:
		var at := GameData.from_web(h[0], h[1])
		var turn := Basis(Vector3.UP, float(h[4]) + PI)
		var seen := 0
		for p in drawn:
			var q := (p - at) * turn
			seen += int(absf(q.x) < h[2] / 2.0 + 0.7 and absf(q.z) < h[3] / 2.0 + 0.7 and q.y > 2.0)
		check(seen > 150, "a house is drawn at %s: %d points above a person's head" % [at, seen])
		for c: Vector2 in [Vector2.ZERO, Vector2(1, 1), Vector2(-1, 1), Vector2(1, -1), Vector2(-1, -1)]:
			var p := at + turn * Vector3(c.x * (h[2] / 2.0 - 0.3), 1.0, c.y * (h[3] / 2.0 - 0.3))
			check(_solid(w, p, 0.05), "the house at %s has a wall at %s" % [at, p])
	for p: Array in [["the well", w.well], ["the forge", w.forge], ["the bell", w.bell], ["the board", w.board], ["Tanic", w.tanic]]:
		check(_solid(w, p[1] + Vector3(0, 0.6, 0), 0.05), p[0] + " is solid")
	for i in 64:
		var a := TAU * i / 64.0
		var gate := [0.0, PI, -PI / 2, PI / 2].any(func(g: float) -> bool: return absf(angle_difference(a, g)) < 0.15)
		var p := Vector3(sin(a) * 30.0, 1.0, cos(a) * 30.0)
		if gate:
			check(not _solid(w, p, 0.4) or absf(angle_difference(a, roundf(a / (PI / 2)) * PI / 2)) > 0.06, "the gate at %.2f is open" % a)
		else:
			check(_solid(w, p, 0.4), "the palisade is closed at %.2f" % a)
	w.free()


func test_the_ways_are_free() -> void:
	var w := await _village()
	var road := func(x: float, z: float) -> Vector3: return GameData.from_web(x, z)
	for way: Array in [
		["the road to the ring", road.call(1.5, -22), road.call(1.0, -8), road.call(1.0, 26), w.ring],
		["the road to the quarry", road.call(1.0, 1.0), road.call(8.0, 1.6), road.call(22.0, 1.0), road.call(31.5, 0.5)],
		["the west gate", road.call(1.0, -1.0), road.call(-8.0, -3.0), road.call(-14.0, -4.9), road.call(-22.0, -4.7), road.call(-28.0, 0.0), road.call(-34.0, 0.0)],
		["the south gate", road.call(1.5, -22), road.call(1.0, -34)],
	]:
		for i in range(1, way.size() - 1):
			var a: Vector3 = way[i]
			var b: Vector3 = way[i + 1]
			for s in ceili(a.distance_to(b) / 0.5):
				var p := a.move_toward(b, s * 0.5) + Vector3(0, 0.9, 0)
				check(not _solid(w, p, 0.4), "%s is blocked at %s" % [way[0], p])
	# whoever wants to talk, read or pick up has room to stand within reach
	for p: Array in [["bell", w.bell, 2.6], ["board", w.board, 3.0], ["wife", w.wife, 3.2], ["digging", w.digging, 2.6], ["lid", w.lid, 2.2], ["tanic", w.tanic, 2.6]] + w.nodes.map(func(n: GatherNode) -> Array: return [n.name, n.position, 2.0]):
		var room := 0
		for i in 16:
			var at: Vector3 = p[1] + Vector3(sin(TAU * i / 16.0), 0, cos(TAU * i / 16.0)) * (float(p[2]) - 0.5)
			room += int(not _solid(w, Vector3(at.x, 0.9, at.z), 0.4))
		check(room >= 5, "room to stand at the %s: %d of 16" % [p[0], room])
	w.free()


func test_every_trunk_has_one_tree() -> void:
	var w := await _village()
	var stands := _stands(w)
	check(stands.size() > 20, "the wood is in squares: %d" % stands.size())
	var trunks := {}
	for b in w.get_children():
		var shape := (b.get_child(0) as CollisionShape3D).shape as BoxShape3D if b is StaticBody3D and b.get_child(0) is CollisionShape3D else null
		if shape and is_equal_approx(shape.size.y, 5.0):
			trunks[_spot(b.position)] = true
	check(trunks.size() > 200, "trunks: %d" % trunks.size())
	for eye: Vector3 in [Vector3(-1.5, 2, 23), GameData.from_web(5, 50), Vector3(-60, 2, 40)]:
		for s: Stand in stands:
			s.refresh(eye, 60.0)
		var drawn := _drawn("trees")
		check(drawn.twice == 0, "each tree is drawn once: %d are drawn again" % drawn.twice)
		check(drawn.shaded_twice == 0, "one shadow a tree at most: %d throw two" % drawn.shaded_twice)
		var near := 0
		var told := {}
		for s: Stand in stands:
			if not s.wood:
				continue
			var right := 0
			var alike := 0
			var shadows := 0
			for t: Array in s.showing():
				var at: Vector3 = t[0]
				var key := _spot(at)
				check(trunks.has(key), "a tree without a trunk at %s" % at)
				check(not told.has(key), "two trees on one trunk at %s" % at)
				told[key] = true
				var far := Vector2(at.x - eye.x, at.z - eye.z).length()
				var want := 0 if far < Stand.near() else (1 if far < Stand.middle_reach() else 2)
				near += int(want == 0)
				right += int(t[1] == want and drawn.shows.has(key) and drawn.shows[key].detail == want)
				alike += int(drawn.shows.has(key) and _is_like(s, at, drawn.shows[key]))
				shadows += int(drawn.shades.has(key) == (far < 72.0) and (not drawn.shades.has(key) or drawn.shades[key].at.origin.distance_to(at) < 0.01))
			check(right == s.count(), "each shows the shape for its distance: %d of %d" % [right, s.count()])
			check(alike == s.count(), "each keeps its kind, its place and its size: %d of %d" % [alike, s.count()])
			check(shadows == s.count(), "whatever the sun's map can hold throws a shadow: %d of %d" % [shadows, s.count()])
		check(drawn.shows.keys().all(func(k: Vector2i) -> bool: return told.has(k)), "nothing is drawn that no square knows of")
		check(drawn.shades.keys().all(func(k: Vector2i) -> bool: return told.has(k)), "nor any shadow")
		check(trunks.size() == drawn.shows.size() and trunks.size() == told.size(), "every trunk has one tree from %s: %d of %d" % [eye, drawn.shows.size(), trunks.size()])
		check(near < 40, "few fine trees at once: %d" % near)
	w.free()


func test_undergrowth_shrinks_away() -> void:
	Settings.put("preset", "performance")
	var w := await _village()
	var beds := _stands(w).filter(func(s: Stand) -> bool: return not s.wood)
	check(beds.size() > 20, "the undergrowth is in squares: %d" % beds.size())
	var small := 0
	for eye: Vector3 in [GameData.from_web(-48, 30), GameData.from_web(-46, 31), GameData.from_web(1.5, 44), Vector3(0, 2, 0)]:
		for s: Stand in beds:
			s.refresh(eye, 60.0)
		var drawn := _drawn("beds")
		check(drawn.twice == 0 and drawn.shaded_twice == 0, "each bed is drawn once and throws one shadow")
		var wrong := 0
		var there := 0
		for s: Stand in beds:
			for k: Array in s._kinds:
				for t: Transform3D in k[0]:
					var at := s.to_global(t.origin)
					var far := Vector2(at.x - eye.x, at.z - eye.z).length()
					var reach := Stand.MIDDLE_LOW / sqrt(2.0)
					var is_: Dictionary = drawn.shows.get(_spot(at), {})
					if far >= reach:
						wrong += int(not is_.is_empty())
						continue
					there += 1
					var left := clampf((reach - far) / 8.0, 0.02, 1.0)
					small += int(left < 1.0)
					if is_.is_empty() or is_.detail != int(far >= Stand.FINE_LOW / sqrt(2.0)):
						wrong += 1
					elif absf(is_.at.basis.y.length() / t.basis.y.length() - left) > 0.001:
						wrong += 1
		check(wrong == 0, "%d beds are wrong from %s" % [wrong, eye])
		check(there == drawn.shows.size(), "%d beds within reach, %d drawn" % [there, drawn.shows.size()])
	check(small > 20, "some are on their way out: %d" % small)
	Settings.put("preset", "auto")
	w.free()


## A square may be in the scene and not to be seen yet: the land shows a new set of them all at once.
func test_only_what_is_shown_is_drawn() -> void:
	check(Stand.pools().is_empty(), "nothing is left of the lands before: %d" % Stand.pools().size())
	var at: Array[Transform3D] = []
	for i in 9:
		at.append(Transform3D(Basis(Vector3.UP, i).scaled(Vector3.ONE * (0.8 + i * 0.1)), Vector3(i * 3.0, 0, 5)))
	var under := Node3D.new()
	under.position = Vector3(100, 2, -40)
	under.visible = false
	under.add_child(Woods.stand(Vector2i(3, -2), at))
	add_child(under)
	Stand.look_round(under.position)
	check(_things() == 0, "a hidden square is not drawn: %d" % _things())
	for i in 2:
		under.visible = true
		var drawn := _drawn("trees")
		check(drawn.shows.size() == 9 and drawn.shades.size() == 9 and _things() == 18, "all of it is there at once when it is shown: %d" % _things())
		for t in at:
			check(drawn.shows.has(_spot(under.position + t.origin)), "a tree stands at %s" % t.origin)
		under.visible = false
		check(_things() == 0, "and gone when it is hidden: %d" % _things())
	under.visible = true
	remove_child(under)
	check(_things() == 0 and Stand.pools().is_empty(), "nothing is kept for a square that has left")
	add_child(under)
	check(_things() == 18, "it may come back")
	under.free()
	check(Stand.pools().is_empty(), "nothing is left over")
	for i in 2:
		var w := await _village()
		Stand.look_round(Vector3.ZERO, 1000)
		check(_things() > 400, "a land has its trees each time it is made: %d" % _things())
		w.free()
		check(Stand.pools().is_empty(), "and takes them with it: %d are left" % Stand.pools().size())


func test_the_wood_is_a_few_draws() -> void:
	Settings.put("preset", "performance")
	var w := await _village()
	var foot := Node3D.new()
	add_child(foot)
	w.wilds.focus = foot
	for v: Array in [["the village gate", 1.5, -26.0, 25], ["the edge of the wood", 1.5, 44.0, 30], ["the deep wood", -48.0, 30.0, 30], ["the hills", -46.0, 140.0, 25]]:
		foot.position = GameData.from_web(v[1], v[2])
		await frames(4)
		while not w.wilds.is_settled:
			await get_tree().process_frame
		Stand.look_round(foot.position, 1000)
		var seen := 0
		var shades := 0
		var tris := 0
		for p: Stand.Pool in Stand.pools():
			if p.used:
				seen += int(not p.shade)
				shades += int(p.shade)
				tris += _tris(p.shape) * p.used * (int(Settings.preset().shadow_splits) if p.shade else 1)
		# a shape's shadows go into the sun's map once for each of its parts
		var all := seen + shades * int(Settings.preset().shadow_splits)
		print("BENCH trees and undergrowth from %s: %d draws (%d shapes, %d shadows), %d triangles" % [v[0], all, seen, shades, tris])
		check(seen >= 5, "there are trees from %s: %d shapes" % [v[0], seen])
		check(all <= v[3], "from %s: %d draws, %d at most" % [v[0], all, v[3]])
	foot.free()
	Settings.put("preset", "auto")
	w.free()


## Walks out of the village's wood into the hills as the game does, a few squares a frame while the land comes and goes.
func test_the_wood_keeps_up_with_a_walk() -> void:
	Settings.put("preset", "performance")
	var w := await _village()
	w.set_process(false)
	var foot := Node3D.new()
	add_child(foot)
	w.wilds.focus = foot
	var from := GameData.from_web(-48, 30)
	var way := (from * Vector3(1, 0, 1)).normalized()
	var spent := 0
	var worst := 0
	var steps := 0
	for leg in 4:
		for i in 600:
			foot.position = from + way * (steps / 60.0 * 5.0)
			steps += 1
			var t := Time.get_ticks_usec()
			Stand.look_round(foot.position)
			t = Time.get_ticks_usec() - t
			spent += t
			worst = maxi(worst, t)
			await get_tree().process_frame
		# the eye stops: every square has had its turn within a quarter of a second or so
		for i in 30:
			Stand.look_round(foot.position)
			await get_tree().process_frame
		var stands := w.find_children("*", "", true, false).filter(func(n: Node) -> bool: return n is Stand and (n as Stand).is_visible_in_tree() and (n as Stand).wood)
		var drawn := _drawn("trees")
		var wrong := 0
		var trees := 0
		for s: Stand in stands:
			for t: Array in s.showing():
				trees += 1
				var far := Vector2(t[0].x - foot.position.x, t[0].z - foot.position.z).length()
				var is_: Dictionary = drawn.shows.get(_spot(t[0]), {})
				# a square is looked at again after two metres
				var fits := func(give: float) -> bool: return is_.detail == (0 if far + give < Stand.near() else (1 if far + give < Stand.middle_reach() else 2))
				if is_.is_empty() or is_.at.origin.distance_to(t[0]) > 0.01 or not (fits.call(-Stand.STEP) or fits.call(0.0) or fits.call(Stand.STEP)):
					wrong += 1
		check(trees > 300, "trees all round after %d m: %d" % [steps / 12, trees])
		check(wrong == 0 and drawn.twice == 0, "%d of %d are wrong after %d m, %d drawn twice" % [wrong, trees, steps / 12, drawn.twice])
		check(drawn.shows.size() == trees, "nothing is left behind: %d drawn, %d stand there" % [drawn.shows.size(), trees])
	print("BENCH looking round while walking 200 m: %.3f ms a frame, %.3f at worst" % [spent / 1000.0 / steps, worst / 1000.0])
	foot.free()
	Settings.put("preset", "auto")
	w.free()


func _stands(w: Hearthfen) -> Array[Node]:
	return w.find_children("*", "", true, false).filter(func(n: Node) -> bool: return n is Stand and n.get_parent() == w)


func _spot(at: Vector3) -> Vector2i:
	return Vector2i(roundi(at.x * 100), roundi(at.z * 100))


## All that is drawn for the squares, shadows too.
func _things() -> int:
	return Stand.pools().reduce(func(sum: int, p: Stand.Pool) -> int: return sum + p.used, 0)


## What is drawn of one file's shapes, by its place: {kind, detail, mesh, at}, and how many things are drawn more than once.
func _drawn(file: String) -> Dictionary:
	var names := {}
	for n: String in Look.shapes(file):
		names[Look.mesh(file, n)] = n
	var out := {"shows": {}, "shades": {}, "twice": 0, "shaded_twice": 0}
	for p: Stand.Pool in Stand.pools():
		if not names.has(p.shape):
			continue
		var n: String = names[p.shape]
		for i in p.used:
			var key := _spot(p.at[i].origin)
			var into: Dictionary = out.shades if p.shade else out.shows
			if into.has(key):
				out["shaded_twice" if p.shade else "twice"] += 1
			into[key] = {"kind": n.get_slice("_", 0), "detail": int(n.get_slice("_", 2)), "mesh": p.shape, "at": p.at[i]}
	return out


## A tree may be drawn in the shape of another, but not as another kind, nor elsewhere, nor taller or lower than it is.
func _is_like(s: Stand, at: Vector3, is_: Dictionary) -> bool:
	for k: Array in s._kinds:
		for t: Transform3D in k[0]:
			if s.to_global(t.origin).distance_to(at) < 0.001:
				var own: String = Look.shapes("trees").find_key(k[1][0])
				var high := (k[1][0] as Mesh).get_aabb().end.y * t.basis.y.length()
				var shown := (is_.mesh as Mesh).get_aabb().end.y * (is_.at as Transform3D).basis.y.length()
				return is_.mesh == k[1][is_.detail] and is_.kind == own.get_slice("_", 0) and is_.at.origin.distance_to(at) < 0.01 and absf(shown / high - 1.0) < 0.06
	return false


func test_grass_grows_on_grass() -> void:
	var w := await _village()
	var g := w.grass
	var road := g.plan.grass(-1.0, -14.0)
	check(road < 0.1, "none on the road: %.2f" % road)
	check(g.plan.grass(12.0, 13.0) < 0.1, "none in a house")
	var meadow := 0.0
	for i in 40:
		meadow += g.plan.grass(-60.0 + i * 0.7, 60.0 - i * 0.4) / 40.0
	check(meadow > 0.4, "plenty outside: %.2f" % meadow)
	for c: Vector2i in [Vector2i(-1, 1), Vector2i(3, 2), Vector2i(-6, 0), Vector2i(20, 14)]:
		var a := g.square(c, 400)
		check(a == g.square(c, 400), "the same each time")
		check(a.size() % 16 == 0, "whole tufts")
		var wrong := 0
		for i in a.size() / 16:
			var x := a[i * 16 + 3]
			var z := a[i * 16 + 11]
			var y := a[i * 16 + 7]
			wrong += int(Vector2i(floori(x / Grass.CELL), floori(z / Grass.CELL)) != c)
			if maxf(absf(x), absf(z)) < WildsShape.INNER:
				wrong += int(absf(y) > 0.01 or g.plan.grass(x, z) <= 0.0 or g.hole.has_point(Vector2(x, z)))
			else:
				wrong += int(absf(y - w.wilds.shape.height(x, z)) > 0.01)
		check(wrong == 0, "%d tufts of square %s in the wrong place" % [wrong, c])
	var pit := Vector2i(((Vector2(w.site.position.x, w.site.position.z) + w.site.half_width()) / Grass.CELL).floor())
	check(g.square(pit, 400).is_empty(), "none over the pit")
	w.free()


func test_grass_follows_the_eye() -> void:
	var w := await _village()
	var g := w.grass
	for preset: String in ["performance", "balanced"]:
		Settings.put("preset", preset)
		var most := 0
		for eye: Vector2 in [Vector2(-1.5, 23), Vector2(8, 40), Vector2(-60, -50), Vector2(-1.5, 23)]:
			for i in 400:
				g.step(eye)
				if g.is_settled():
					break
				OS.delay_msec(1)
			check(g.is_settled(), "settles at %s on %s" % [eye, preset])
			var tris := 0
			for c: Vector2i in g.shown():
				var n: MultiMeshInstance3D = g.shown()[c]
				tris += (n.multimesh.visible_instance_count * 18) if n.multimesh else 0
			most = maxi(most, tris)
			check(g.shown().has(Vector2i((eye / Grass.CELL).floor())), "grass where the eye is")
		print("BENCH grass on %s: at most %d triangles all round, %d pieces" % [preset, most, g.get_child_count()])
		check(most < {"performance": 200000, "balanced": 500000}[preset], "a bounded number: %d" % most)
		check(g.get_child_count() < 140, "pieces are used again: %d" % g.get_child_count())
	w.free()


func test_the_land_is_dressed() -> void:
	var w := await _village()
	check(w.find_child("VillageLook", false, false) != null, "the village has its shapes")
	for n in w.find_children("*", "MeshInstance3D", true, false):
		var m := n as MeshInstance3D
		check(not (m.mesh is PrismMesh), "no greybox roof is left: %s" % m.get_path())
	var under := w.find_children("*", "MeshInstance3D", true, false).filter(func(n: Node) -> bool: return (n as MeshInstance3D).material_override == Look.material("village_ground"))
	check(under.size() == 4, "four slabs of village ground: %d" % under.size())
	var lights := w.find_children("*", "OmniLight3D", true, false)
	var notes: Dictionary = (load("res://art/world/village.json") as JSON).data
	for p: Array in notes.lamps + notes.fires:
		check(lights.any(func(l: OmniLight3D) -> bool: return l.global_position.distance_to(Vector3(p[0], p[1], p[2])) < 0.5), "the lamp at %s is lit" % [p])
	check(lights.size() <= 15, "not many more lamps than the 13 there were: %d" % lights.size())
	w.free()


func _village() -> Hearthfen:
	var w := Hearthfen.new()
	add_child(w)
	await frames(3)
	return w


func _solid(w: Hearthfen, at: Vector3, r: float) -> bool:
	var q := PhysicsShapeQueryParameters3D.new()
	var s := SphereShape3D.new()
	s.radius = r
	q.shape = s
	q.transform.origin = at
	return not w.get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty()


func _tris(m: Mesh) -> int:
	return m.surface_get_arrays(0)[Mesh.ARRAY_INDEX].size() / 3 if m else 0


## Every corner drawn by the village's own shapes.
func _points(w: Hearthfen) -> PackedVector3Array:
	var out := PackedVector3Array()
	var look := w.find_child("VillageLook", false, false)
	if look:
		for n in look.get_children():
			if n is MeshInstance3D:
				out.append_array(n.global_transform * (n.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX] as PackedVector3Array))
	return out
