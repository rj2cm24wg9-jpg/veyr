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
	var stands := w.find_children("*", "", true, false).filter(func(n: Node) -> bool: return n is Stand and n.get_parent() == w)
	check(stands.size() > 20, "the wood is in squares: %d" % stands.size())
	var trunks := {}
	for b in w.get_children():
		var shape := (b.get_child(0) as CollisionShape3D).shape as BoxShape3D if b is StaticBody3D and b.get_child(0) is CollisionShape3D else null
		if shape and is_equal_approx(shape.size.y, 5.0):
			trunks[Vector2i(roundi(b.position.x * 100), roundi(b.position.z * 100))] = 0
	check(trunks.size() > 200, "trunks: %d" % trunks.size())
	for eye: Vector3 in [Vector3(-1.5, 2, 23), GameData.from_web(5, 50), Vector3(-60, 2, 40)]:
		for k in trunks:
			trunks[k] = 0
		var near := 0
		for s: Stand in stands:
			if not s.wood:
				continue
			s.refresh(eye, 60.0)
			var shadows := 0
			var drawn := 0
			for n: MultiMeshInstance3D in s.get_children():
				if n.visible and n.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY:
					shadows += n.multimesh.visible_instance_count
				elif n.visible:
					drawn += n.multimesh.visible_instance_count
			check(drawn == s.count(), "each tree of a square is drawn once: %d of %d" % [drawn, s.count()])
			check(shadows <= s.count(), "one shadow a tree at most")
			var right := 0
			for t: Array in s.showing():
				var at: Vector3 = t[0]
				var key := Vector2i(roundi(at.x * 100), roundi(at.z * 100))
				check(trunks.has(key), "a tree without a trunk at %s" % at)
				trunks[key] = trunks.get(key, 0) + 1
				var far := Vector2(at.x - eye.x, at.z - eye.z).length()
				near += int(t[1] == 0)
				right += int((t[1] == 0) == (far < Stand.near()) and (t[1] == 2) == (far >= Stand.middle_reach()))
			check(right == s.count(), "each shows the shape for its distance: %d of %d" % [right, s.count()])
		check(trunks.values().all(func(n: int) -> bool: return n == 1), "every trunk has one tree from %s" % eye)
		check(near < 40, "few fine trees at once: %d" % near)
	w.free()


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
