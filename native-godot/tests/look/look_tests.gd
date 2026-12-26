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
	for shape: String in Look.shapes("floor"):
		var d := int(shape.get_slice("_", 2))
		var n := _tris(Look.mesh("floor", shape))
		check(n < [1300, 400, 100][d], "%s has %d triangles" % [shape, n])
		check(d == 0 or n < _tris(Look.mesh("floor", "%s_%d" % [shape.rsplit("_", true, 1)[0], d - 1])) * 0.6, "%s is coarser than the one before" % shape)
	var all := 0
	for k: String in Look.shapes("village"):
		var m := Look.mesh("village", k)
		all += _tris(m)
		check(m.get_surface_count() == 1, k + " is one draw")
		check(m.surface_get_arrays(0)[Mesh.ARRAY_TEX_UV2] != null, k + " says what it is made of")
	check(all < 90000, "the whole village: %d triangles" % all)


## The Compatibility renderer (Xbox One) wants colours another way: shaders/look/older.gdshaderinc. Forgetting it in one place
## burns out or greys what is drawn there, and only there.
func test_the_older_renderer_is_told_the_same_colours() -> void:
	var colour := RegEx.create_from_string("uniform sampler2D(?:Array)? (\\w+) : source_color")
	for file in DirAccess.get_files_at("res://shaders/look"):
		if not file.ends_with(".gdshader") or file == "vignette.gdshader":
			continue
		var text := FileAccess.get_file_as_string("res://shaders/look/" + file)
		check(text.contains("older.gdshaderinc"), file + " knows the older renderer")
		var all := text + FileAccess.get_file_as_string("res://shaders/look/ground.gdshaderinc")
		for m in colour.search_all(all):
			var reads := RegEx.create_from_string("(.{0,5})texture\\w*\\(%s," % m.get_string(1))
			for r in reads.search_all(text):
				check(r.get_string(1).ends_with("read("), "%s reads %s as light" % [file, m.get_string(1)])
		if text.contains("shader_type sky") or text.contains("unshaded"):
			check(text.contains("written("), file + " gives back a colour of the screen")
		else:
			check(text.contains("FINISH(") and (text.contains("SUN(") or text.contains("plain_light.gdshaderinc")), file + " adds the sun as light")


func test_the_older_renderer_gets_less_sun_but_some() -> void:
	for hour: float in [6.0, 9.0, 13.0, 18.6, 23.0]:
		var l := HourLight.new()
		l.at(hour, 0, "over", 0.0, {})
		var s := PaintedDusk.share(l, l.exposure / PaintedDusk.ACES)
		check(s >= 0.05 and s <= 1.0, "at %.1f the lamp gives %.2f of the sun" % [hour, s])
		if hour == 13.0:
			check(s < 0.8, "at noon the sun would burn out: %.2f" % s)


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
	for p: Array in [["the well", w.well], ["the forge", w.forge], ["the board", w.board]]:
		check(_solid(w, p[1] + Vector3(0, 0.6, 0), 0.05), p[0] + " is solid")
	for i in 64:
		var a := TAU * i / 64.0
		var gate := [0.0, PI, -PI / 2].any(func(g: float) -> bool: return absf(angle_difference(a, g)) < 0.15)
		var p := Vector3(sin(a) * 30.0, 1.0, cos(a) * 30.0)
		if gate:
			check(not _solid(w, p, 0.4) or absf(angle_difference(a, roundf(a / (PI / 2)) * PI / 2)) > 0.06, "the gate at %.2f is open" % a)
		else:
			check(_solid(w, p, 0.4), "the palisade is closed at %.2f" % a)
	w.free()


## What the browser game has in the village, place by place (web/src/game/world/overworld.ts): something is drawn there as
## high as it stands there, and whoever walks into it is stopped.
func test_everything_is_where_the_original_has_it() -> void:
	var w := await _village()
	var drawn := _points(w)
	for p: Array in [
		["a lamp post", 3.5, -18.0, 2.7, true], ["a lamp post", -1.8, -8.0, 2.7, true], ["a lamp post", 3.4, 1.5, 2.7, true], ["a lamp post", -1.6, 13.0, 2.7, true],
		["a lamp post", 3.6, 22.0, 2.7, true], ["a lamp post", 8.0, 3.5, 2.7, true], ["a lamp post", 22.0, 3.2, 2.7, true], ["a lamp post", -6.0, -2.0, 2.7, true],
		["the smithy's sign", 9.5, 11.8, 1.9, true], ["the workbench's sign", 3.75, 15.8, 1.9, true], ["the hives' sign", 11.4, -11.0, 1.9, true], ["the home's sign", -7.0, -9.6, 1.9, true],
		["the north gate's sign", 4.2, 27.6, 1.9, true], ["the east road's sign", 27.5, 3.4, 1.9, true], ["the market's sign", 3.9, -8.1, 1.9, true],
		["the two crates, one on the other", 14.14, 2.62, 1.2, true], ["a crate", 12.7, 2.9, 0.6, true], ["a barrel on its end", 9.7, 1.95, 0.85, true], ["a barrel on its side", 11.4, 1.75, 0.6, true],
		["the fuel loft", 14.2, 5.6, 2.9, true], ["the crate up on it", 14.62, 5.4, 3.5, true],
		["the chest at the door", -8.3, -16.0, 0.8, true], ["the bedroll", -7.6, -12.0, 0.1, false],
	]:
		var at := GameData.from_web(p[1], p[2])
		var top := 0.0
		for q in drawn:
			if Vector2(q.x - at.x, q.z - at.z).length() < 0.62:
				top = maxf(top, q.y)
		check(top >= p[3] - 0.01, "%s stands at %.1f, %.1f: something %.2f m high is drawn, %.2f wanted" % [p[0], p[1], p[2], top, p[3]])
		if p[4]:
			check(_solid(w, at + Vector3(0, 0.6, 0), 0.3), "%s at %.1f, %.1f is solid" % [p[0], p[1], p[2]])
	w.free()


## Words are read off one painted sheet: every sign wears its own part of it, and the letters are there to be seen.
func test_the_signs_have_their_words() -> void:
	var sheet := (load("res://art/look/signs.png") as Texture2D).get_image()
	check(sheet.get_width() == 1024 and sheet.get_height() == 768, "the sheet is %d by %d" % [sheet.get_width(), sheet.get_height()])
	var on: Dictionary[Vector2i, int] = {}
	var a := Look.mesh("village", "signs").surface_get_arrays(0)
	var at: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var uv: PackedVector2Array = a[Mesh.ARRAY_TEX_UV]
	for i in at.size():
		check(Rect2(-0.0005, -0.0005, 1.001, 1.001).has_point(uv[i]), "a corner off the sheet: %s" % uv[i]) # the import rounds to 1/16384
		var spot := Vector2i(roundi(at[i].x), roundi(at[i].z))
		on[spot] = on.get(spot, 0) + 1
	for s: Array in [["the smithy's", 9.5, 11.8], ["the north gate's", 4.2, 27.6], ["the market's", 3.9, -8.1], ["the board's papers", 5.0, -12.4], ["the well's", -3.6, -6.0]]:
		var near := 0
		for spot: Vector2i in on:
			near += on[spot] if Vector2(spot).distance_to(Vector2(-s[1], -s[2])) < 2.2 else 0
		check(near >= 8, "%s painted boards are there: %d corners" % [s[0], near])


## The original has no cobbles, only flags sunk where the market stood, and earth where people stand and work.
func test_the_ground_is_worn_where_the_original_is() -> void:
	for p: Array in [["before the stall", 4.9, -4.8, true], ["at the supper table", 9.0, -14.4, true], ["at the honey press", 14.1, -3.0, true], ["at Tanic's workshop", -8.0, 13.2, true], ["at the heart of the village", -1.0, -1.0, false], ["west of the bell", -9.0, 2.0, false]]:
		var bare := FloorPlan.worn_at(-float(p[1]), -float(p[2]))
		check((bare > 0.6) == p[3], "%s the ground is %s: %.2f" % [p[0], "worn" if p[3] else "not worn", bare])


## The pictures of the land give back what the browser game itself answers at the same places of its map.
func test_the_land_is_painted_as_the_original_is() -> void:
	var told: Array = (load("res://tests/look/land_golden.json") as JSON).data
	check(told.size() == 20, "places asked: %d" % told.size())
	for s: Dictionary in told:
		var at := GameData.from_web(s.x, s.z)
		# a square of the browser's map begins at its corner, and turning the map half round swaps the corners
		var g := Over.growth_at(at.x - 0.25, at.z - 0.25)
		check(absf(g.r - s.cover) < 0.01 and absf(g.g - s.tall) < 0.01 and absf(g.b - s.broad) < 0.01 and absf(g.a - s.wild) < 0.01, "what grows at %s, %s: %s, it should be %s %s %s %s" % [s.x, s.z, g, s.cover, s.tall, s.broad, s.wild])
		var past := Over.way_at(at.x, at.z)
		check(absf(past - clampf(s.way, -3.0, 3.0)) < 0.06, "%.2f m past the road's edge at %s, %s, it should be %.2f" % [past, s.x, s.z, s.way])
	check(Over.growth_at(-400, 0).r == 0.0 and Over.way_at(-400, 0) == 3.0, "past the edge of the map there is neither grass nor road")
	for t: Array in [[Over.growth(), 696, 568], [Over.way(), 697, 569]]:
		check(t[0].get_width() == t[1] and t[0].get_height() == t[2], "a picture is %d by %d" % [t[0].get_width(), t[0].get_height()])
	check(Over.ground().get_layers() == 4 and Over.ground().get_width() == 175 and Over.ground().get_height() == 143, "the ground's colours are four pictures")
	# the painted colour in the village's heart is its own green, 667040 in the browser's table
	var c := Over.color_at(1.0, 9.0)
	check(absf(c.r8 - 0x66) < 14 and absf(c.g8 - 0x70) < 14 and absf(c.b8 - 0x40) < 14, "the village's ground is painted %s" % c.to_html(false))


## Four slabs leave the pit of the copper hill open. They are one draw: each of its own costs up to four a frame.
func test_the_village_floor_is_one_draw() -> void:
	var w := await _village()
	var land := w.get_children().filter(func(n: Node) -> bool: return n is MeshInstance3D and n.material_override == Look.land())
	check(land.size() == 1 and land[0].mesh.get_surface_count() == 1, "the floor is %d shapes" % land.size())
	var box: AABB = land[0].mesh.get_aabb()
	check(box.size.is_equal_approx(Vector3(Hearthfen.HALF * 2, Hearthfen.FLOOR_DEEP, Hearthfen.HALF * 2)) and is_zero_approx(box.end.y), "it lies as it did: %s" % box)
	w.free()


## The twelve stones round Cookie's ring and the cairn on the hill: rocks in two draws, each on its spot and standing on the ground.
func test_ring_and_cairn_are_rocks() -> void:
	var w := await _village()
	for k: Array in [["RingStones", w.ring, 12, 13.2], ["Cairn", w.lookout, 4, 2.0]]:
		var n := w.get_node(k[0]) as MultiMeshInstance3D
		check(n != null and n.multimesh.instance_count == k[2] and n.material_override == Look.grown(), k[0] + " wears the look of the woods")
		for i in n.multimesh.instance_count:
			var box: AABB = n.get_meta("stands")[i] * n.multimesh.mesh.get_aabb()
			var off := box.get_center() - (k[1] as Vector3)
			check(Vector2(off.x, off.z).length() < k[3], "%s %d is in its place: %s" % [k[0], i, off])
			check(k[0] == "Cairn" or (box.position.y < 0.0 and box.end.y > 1.4 and box.end.y < 2.9), "%s %d stands on the ground: %s" % [k[0], i, box])
	w.free()


func test_the_ways_are_free() -> void:
	var w := await _village()
	var road := func(x: float, z: float) -> Vector3: return GameData.from_web(x, z)
	for way: Array in [
		["the road to the ring", road.call(1.5, -22), road.call(1.0, -8), road.call(1.0, 26), w.ring],
		["the road to the quarry", road.call(1.0, -0.5), road.call(8.0, 0.4), road.call(22.0, 0.4), road.call(31.5, 0.0)],
		["the way to the miner's door", road.call(1.0, -1.0), road.call(-7.0, -4.0), road.call(-13.6, -4.2)],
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
		var low := {}
		for s: Stand in stands:
			if not s.wood:
				for t: Array in s.showing():
					low[_spot(t[0])] = true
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
				right += int(t[1] == want and drawn.shows.has(key) and drawn.shows[key].detail == mini(want, _plainest(drawn.shows[key].kind)))
				alike += int(drawn.shows.has(key) and _is_like(s, at, drawn.shows[key]))
				shadows += int(drawn.shades.has(key) == (far < 72.0) and (not drawn.shades.has(key) or drawn.shades[key].at.origin.distance_to(at) < 0.01))
			check(right == s.count(), "each shows the shape for its distance: %d of %d" % [right, s.count()])
			check(alike == s.count(), "each keeps its kind, its place and its size: %d of %d" % [alike, s.count()])
			check(shadows == s.count(), "whatever the sun's map can hold throws a shadow: %d of %d" % [shadows, s.count()])
		check(drawn.shows.keys().all(func(k: Vector2i) -> bool: return told.has(k)), "nothing is drawn that no square knows of")
		check(drawn.shades.keys().all(func(k: Vector2i) -> bool: return told.has(k) or low.has(k)), "nor any shadow, a bush's being a small crown's")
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
		var drawn := _drawn("floor")
		check(drawn.twice == 0 and drawn.shaded_twice == 0, "each is drawn once and throws one shadow")
		var wrong := 0
		var there := 0
		for s: Stand in beds:
			for k: Array in s._kinds:
				# a fern, a flower or a mushroom has one shape and goes less far
				var one: bool = k[2].size() == 1
				var reach := (Stand.SMALL if one else Stand.MIDDLE_LOW) / sqrt(2.0)
				for t: Transform3D in k[0]:
					var at := s.to_global(t.origin)
					var far := Vector2(at.x - eye.x, at.z - eye.z).length()
					var is_: Dictionary = drawn.shows.get(_spot(at), {})
					if far >= reach:
						wrong += int(not is_.is_empty())
						continue
					there += 1
					var left := clampf((reach - far) / 8.0, 0.02, 1.0)
					small += int(left < 1.0)
					if is_.is_empty() or is_.detail != int(far >= Stand.FINE_LOW / sqrt(2.0) and not one):
						wrong += 1
					elif absf(is_.at.basis.y.length() / (t.basis * (k[4][is_.detail] as Basis)).y.length() - left) > 0.001:
						wrong += 1
		check(wrong == 0, "%d things are wrong from %s" % [wrong, eye])
		check(there == drawn.shows.size(), "%d things within reach, %d drawn" % [there, drawn.shows.size()])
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
	# a view may ask for 350 draws in all; the village alone takes about 200, and in the deep wood there is no village
	for v: Array in [["the village gate", 1.5, -26.0, 30], ["the edge of the wood", 1.5, 44.0, 40], ["the deep wood", -48.0, 30.0, 40], ["the hills", -46.0, 140.0, 30]]:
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
				var fits := func(give: float) -> bool: return is_.detail == mini(_plainest(is_.kind), 0 if far + give < Stand.near() else (1 if far + give < Stand.middle_reach() else 2))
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


## The last shape a kind comes to with distance. The giants stand over everything else and stay at their second.
func _plainest(kind: String) -> int:
	return 1 if kind == "giant" else 2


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
				var own: String = Look.shapes("trees").find_key(k[2][0]).get_slice("_", 0)
				var high := (k[2][0] as Mesh).get_aabb().end.y * t.basis.y.length()
				var shown := (is_.mesh as Mesh).get_aabb().end.y * (is_.at as Transform3D).basis.y.length()
				return is_.mesh == k[2][is_.detail] and is_.kind == own and is_.at.origin.distance_to(at) < 0.01 and absf(shown / high - 1.0) < 0.06
	return false


func test_the_land_is_dressed() -> void:
	var w := await _village()
	check(w.find_child("VillageLook", false, false) != null, "the village has its shapes")
	for n in w.find_children("*", "MeshInstance3D", true, false):
		var m := n as MeshInstance3D
		check(not (m.mesh is PrismMesh), "no greybox roof is left: %s" % m.get_path())
	var under := w.find_children("*", "MeshInstance3D", true, false).filter(func(n: Node) -> bool: return (n as MeshInstance3D).material_override == Look.land())
	check(under.any(func(n: Node) -> bool: return n.name == "Floor"), "the ground wears the land's own look: %d pieces" % under.size())
	# one light for each lamp and fire the browser game has, none of which throws a shadow
	var lights := w.find_children("*", "OmniLight3D", true, false)
	var notes: Dictionary = (load("res://art/world/village.json") as JSON).data
	for p: Array in notes.lamps + notes.fires:
		check(lights.any(func(l: OmniLight3D) -> bool: return l.global_position.distance_to(Vector3(p[0], p[1], p[2])) < 0.5), "the lamp at %s has its light" % [p])
	check(lights.size() <= 24 and lights.all(func(l: OmniLight3D) -> bool: return not l.shadow_enabled and l.distance_fade_enabled), "few and cheap lights: %d" % lights.size())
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
