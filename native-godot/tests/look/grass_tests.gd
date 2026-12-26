extends "res://tests/play_tests.gd"
## The sward against the browser game's own (web/src/game/look/grass-field.ts): the same dice, no blade missing that should
## be seen, nothing where nothing grows, and no work while the eye stands still.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/look/grass_tests.tscn
## With a screen it also asks the graphics card for its dice and its counts.

const VIEWS := preload("res://tests/look/shots/look_shots.gd").VIEWS
const SEEN: Array[String] = ["spawn", "market", "forge", "bell", "north", "west", "gate", "wood"]
const WIDE := 16.0 / 9.0
const MOST_TRIANGLES := 260000
const MOST_DRAWS := 12
## A metre of the browser game's map, a number, and what gfRand makes of them there (worked out with node).
const DICE := [
	[0, 0, 0, 0.079402, 0.463930, 0.256758],
	[-1, -1, 0, 0.713765, 0.888482, 0.615557],
	[1, -26, 3, 0.333546, 0.534208, 0.782646],
	[5, -7, 4099, 0.114995, 0.265509, 0.028885],
	[-237, 211, 257, 0.998140, 0.009214, 0.997691],
	[12, 40, 5001, 0.117298, 0.026414, 0.512101],
	[-3, 2, 9001, 0.209610, 0.693979, 0.185523],
	[100, -60, 4676, 0.516340, 0.776421, 0.070601],
]
## The houses' walls on the browser game's map: x, z, width, depth, turn.
const HOUSES := [
	[-12, -13, 6.2, 4.6, PI / 2 + 0.25], [-11.5, 10, 7, 5, PI / 2 - 0.08], [-18.5, -1, 5.4, 4.4, PI / 2 + 0.15],
	[14.5, -7, 6, 4.8, -PI / 2 - 0.12], [20.5, 7.5, 5.2, 4.4, -PI / 2 + 0.3], [12, 19.5, 5.6, 4.4, PI + 0.2],
]
const ROADS := [[Vector2(1.5, -22), Vector2(1, -8)], [Vector2(1, -8), Vector2(1, 26)], [Vector2(8, 0.4), Vector2(22, 0.4)]]


func test_the_dice_are_the_originals() -> void:
	for d: Array in DICE:
		var got := _dice(Vector2i(d[0], d[1]), d[2])
		check(got.distance_to(Vector3(d[3], d[4], d[5])) < 0.00001, "metre %d, %d, number %d: %s" % [d[0], d[1], d[2], got])
	# the plants were laid out with the same dice, so they tell whether a metre here is the right one there
	var off := 0
	var all: Array = _plants()
	for p: Array in all:
		var m := Vector2i(floori(-p[0]), floori(-p[1]))
		var a := _dice(m, 5001)
		off += int(absf(m.x + a.x + p[0]) > 0.011 or absf(m.y + a.y + p[1]) > 0.011)
	check(off < all.size() * 0.01, "%d of %d plants do not stand where the dice put them" % [off, all.size()])


## Whatever the way of looking, the set has as many blades on a metre as the original's thinning would show there.
func test_no_blade_is_missing() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 4
	for preset: String in Grass.PRESETS:
		var p: Vector2 = Grass.PRESETS[preset]
		for fov: float in [62.0, 73.0]:
			var laid := Grass.lay(p.x, p.y, Grass.half_view(fov, WIDE))
			var on := _on_metres(laid)
			var kneed := {}
			for k in range(0, laid.near.size(), 4):
				kneed[Vector2i(laid.near[k], laid.near[k + 1])] = true
			var stiff := 0
			var high := tan(deg_to_rad(fov / 2.0))
			var asked := 0
			var missing := 0
			for i in 12000:
				var eye := Vector3(r.randf(), r.randf_range(1.3, 4.9), r.randf())
				var turn := Basis.from_euler(Vector3(deg_to_rad(r.randf_range(-89.0, 25.0)), r.randf() * TAU, 0.0))
				var ray := turn * Vector3(r.randf_range(-high, high) * WIDE, r.randf_range(-high, high), -1.0)
				if ray.y > -0.01:
					continue
				var at := eye + ray * (eye.y / -ray.y)
				var away := at.distance_to(eye)
				if away > p.y * 0.98:
					continue
				asked += 1
				var m := _in_set(Vector2i(floori(at.x), floori(at.z)), -turn.z)
				stiff += int(eye.y < 1.9 and Vector2(at.x, at.z).distance_to(Vector2(eye.x, eye.z)) < 5.0 and not kneed.has(m))
				missing += int(on.get(m, 0) < ceili(Grass.SWARD * p.x * Grass.standing(away) - 0.001))
			check(asked > 4000 and missing == 0, "%s at %d degrees: blades are missing at %d of %d places" % [preset, fov, missing, asked])
			check(stiff == 0, "%s at %d degrees: at %d places by the feet of whoever stands there the blades have no knee" % [preset, fov, stiff])


func test_it_thins_as_the_original() -> void:
	same(snappedf(Grass.standing(3.0), 0.001), 1.0, "all stand near by")
	same(snappedf(Grass.standing(12.0), 0.001), 0.366, "at 12 m")
	same(snappedf(Grass.standing(30.0), 0.001), 0.097, "at 30 m")
	for preset: String in Grass.PRESETS:
		var p: Vector2 = Grass.PRESETS[preset]
		var t := Time.get_ticks_usec()
		var laid_out := Grass.lay(p.x, p.y, Grass.half_view(73.0, WIDE))
		print("BENCH grass %s: laid out in %d milliseconds, at the start and when a setting changes" % [preset, (Time.get_ticks_usec() - t) / 1000])
		var on := _on_metres(laid_out)
		var said: Array[String] = []
		for ring: Vector2 in [Vector2(1, 5), Vector2(7, 11), Vector2(12, 20), Vector2(23, 30), Vector2(31, p.y - 2)]:
			var laid := 0.0
			var want := 0.0
			for m: Vector2i in on:
				var d := Vector2(m).length()
				if d >= ring.x and d < ring.y:
					laid += on[m]
					want += Grass.SWARD * p.x * Grass.standing(d)
			check(laid >= want and laid < want * 1.6, "%s, %s m: %d blades laid for %d" % [preset, ring, laid, want])
			said.append("%.2f" % (laid / want))
		print("  %s: blades laid for one that stands, ring by ring: %s" % [preset, ", ".join(said)])


func test_a_view_costs_no_more_than_it_may() -> void:
	var was := Settings.preset_name()
	var g := await _alone()
	var cam := Camera3D.new()
	g.get_parent().add_child(cam)
	for preset: String in Grass.PRESETS:
		Settings.put("preset", preset)
		var most := Vector2i.ZERO
		for view: String in SEEN:
			_stand(cam, view)
			await _step(g, cam.global_position)
			var got := _cost(g, cam)
			print("BENCH grass %s, %s: %d draws, %d triangles" % [preset, view, got.x, got.y])
			most = Vector2i(maxi(most.x, got.x), maxi(most.y, got.y))
		# the worst places are the woods, where the leafy plants are; look round in each of them
		cam.fov = 73.0
		var views := SEEN.size()
		for c: Vector2i in g.plants():
			for k in 4:
				var at := (Vector2(c) + Vector2(0.25, 0.25) + Vector2(k & 1, k >> 1) * 0.5) * Grass.SQUARE
				g.step(at) # which plants are shown does not wait for the ground
				cam.global_position = Vector3(at.x, Grass.height(g.shape, at.x, at.y) + 1.9, at.y)
				for turn in 16:
					views += 1
					cam.rotation = Vector3(-0.15, TAU * turn / 16.0, 0)
					var got := _cost(g, cam)
					most = Vector2i(maxi(most.x, got.x), maxi(most.y, got.y))
		cam.fov = 62.0
		print("BENCH grass %s, anywhere: at most %d draws, %d triangles in %d views" % [preset, most.x, most.y, views])
		if preset == "performance":
			check(most.x <= MOST_DRAWS and most.y <= MOST_TRIANGLES, "at most %d draws and %d triangles" % [most.x, most.y])
	Settings.put("preset", was)
	g.get_parent().free()


func test_nothing_grows_where_people_walk() -> void:
	for way: Array in ROADS:
		var a: Vector2 = way[0]
		var some := 0.0
		for i in 60:
			var p := -a.lerp(way[1], i / 59.0)
			some += Over.growth_at(p.x, p.y).r / 60.0
		check(some < 0.1, "a share of %.2f stands on the road from %s" % [some, a])
	for h: Array in HOUSES:
		var turn := Basis(Vector3.UP, float(h[4]) + PI)
		var wrong := 0
		for i in 49:
			var p := GameData.from_web(h[0], h[1]) + turn * Vector3((i % 7 - 3) / 7.0 * h[2] * 0.9, 0, (i / 7 - 3) / 7.0 * h[3] * 0.9)
			wrong += int(Over.growth_at(p.x, p.z).r > 0.0)
		check(wrong == 0, "grass at %d places in the house at %d, %d" % [wrong, h[0], h[1]])
	var w := Hearthfen.new()
	add_child(w)
	await frames(3)
	var g := w.grass
	var m := Look.material("grass")
	check(m.get_shader_parameter("growth") == Over.growth(), "the card reads the original's own picture of what grows where")
	var pit: Vector4 = m.get_shader_parameter("hole")
	var half := w.site.half_width()
	check(pit.is_equal_approx(Vector4(w.site.position.x, w.site.position.z, w.site.position.x + half.x * 2.0, w.site.position.z + half.y * 2.0)), "none over the pit: %s" % pit)
	check(g.clear.size() > 2, "there are things to keep clear: %d" % g.clear.size())
	for eye: Vector2 in [Vector2(-1.5, 23), Vector2(40, 10)]:
		await _step(g, Vector3(eye.x, 0, eye.y))
		var low: PackedVector4Array = m.get_shader_parameter("low")
		var told := {}
		for l in low:
			told[Vector3(l.x, l.y, l.z)] = l.w
		check(low.size() <= 32 and int(m.get_shader_parameter("lows")) == low.size(), "a short list: %d" % low.size())
		var near := g.clear.filter(func(c: Vector3) -> bool: return eye.distance_to(Vector2(c.x, c.y)) < 20.0)
		check(near.all(func(c: Vector3) -> bool: return is_equal_approx(told.get(c, 1.0), 0.1)), "grass stands no higher than 10 cm over what lies near %s" % eye)
	for c: Vector2i in g.plants():
		for p: Vector3 in g.plants()[c]:
			check(not g.hole.has_point(Vector2(p.x, p.z)) and not g.clear.any(func(l: Vector3) -> bool: return Vector2(l.x, l.y).distance_to(Vector2(p.x, p.z)) < l.z), "a plant hides something at %s" % p)
	w.free()


func test_the_plants_are_all_there() -> void:
	var g := await _alone()
	var n := 0
	var kinds: Array[int] = [0, 0, 0]
	for p: Array in _plants():
		kinds[int(p[2])] += 1
	for c: Vector2i in g.plants():
		for p: Vector3 in g.plants()[c]:
			n += 1
			var flat := maxf(absf(p.x), absf(p.z)) < WildsShape.INNER
			check(Vector2i((Vector2(p.x, p.z) / Grass.SQUARE).floor()) == c and is_equal_approx(p.y, 0.0 if flat else g.shape.height(p.x, p.z)), "a plant of %s stands at %s" % [c, p])
	same(n, _plants().size(), "plants")
	check(kinds[1] > kinds[0] and kinds[0] > kinds[2] and kinds[2] > 100, "fern, dock and reed as in the original: %s" % [kinds])
	g.get_parent().free()


func test_the_set_follows_the_eye() -> void:
	var g := await _alone()
	var nodes := g.get_child_count()
	await _step(g, Vector3(-1.5, 2, 23))
	var moves := g.moves
	for i in 50:
		g.step(Vector2(-1.5 + 0.009 * i, 23.4))
	same(g.moves, moves, "nothing is done while the eye stays in its metre")
	g.step(Vector2(-0.9, 23.4))
	same(g.moves, moves + 1, "one move for a metre")
	var t := Time.get_ticks_usec()
	for i in 2000:
		g.step(Vector2(-0.9, 23.4))
	var each := (Time.get_ticks_usec() - t) / 2000.0
	print("BENCH grass: %.2f microseconds a frame while nothing moves" % each)
	check(each < 50.0, "standing still costs %.1f microseconds" % each)
	var walk := PackedInt64Array()
	for i in 400:
		t = Time.get_ticks_usec()
		g.step(Vector2(-1.0 + i * 0.25, 23.4 + i * 0.1))
		walk.append(Time.get_ticks_usec() - t)
	walk.sort()
	print("BENCH grass: a walk of 100 m: %d microseconds a frame in the middle, %d the longest" % [walk[200], walk[399]])
	await _step(g, Vector3(99, 0, 63))
	same(g.get_child_count(), nodes, "no node is made or freed on the way")
	for v: Vector2 in [Vector2(99, 63), Vector2(-100, -100)]:
		await _step(g, Vector3(v.x, 0, v.y))
		for c: Vector2i in g.plants():
			var r := Rect2(Vector2(c) * Grass.SQUARE, Vector2.ONE * Grass.SQUARE)
			var far := v.distance_to(v.clamp(r.position, r.end))
			check(g.shows(c) == (far < 46.0), "the plants of %s, %.0f m off" % [c, far])
	g.get_parent().free()


## The picture of the ground that the blades stand on, against the land itself.
func test_it_stands_on_the_ground() -> void:
	var g := await _alone()
	for eye: Vector2 in [Vector2(0, 0), Vector2(-100, -100), Vector2(100, 40), Vector2(-150, 60)]:
		await _step(g, Vector3(eye.x, 0, eye.y))
		var worst := 0.0
		for i in 400:
			var at := eye + Vector2.from_angle(i * 2.4) * (i / 400.0) * 40.0
			var want := Grass.height(g.shape, at.x, at.y)
			worst = maxf(worst, absf(g.ground_at(at.x, at.y).x - want))
			if absf(maxf(absf(at.x), absf(at.y)) - WildsShape.INNER) > 2.0:
				var dx := Grass.height(g.shape, at.x + 0.5, at.y) - Grass.height(g.shape, at.x - 0.5, at.y)
				check(absf(g.ground_at(at.x, at.y).y - dx) < 0.03, "the slope at %s" % at)
		check(worst < 0.04, "round %s blades stand up to %.3f m off the ground" % [eye, worst])
	g.get_parent().free()


func test_it_makes_way() -> void:
	var g := await _alone()
	g.wade(0.016)
	check(g.wake()[0].y < -1000.0, "nobody wades")
	var hero := Node3D.new()
	add_child(hero)
	g.hero = hero
	hero.position = Vector3(3, 0, 20)
	g.wade(0.016)
	for p in g.wake():
		check(p.is_equal_approx(hero.position), "whoever arrives has no wake: %s" % p)
	for i in 30:
		hero.position.x += 5.0 / 60.0
		g.wade(1.0 / 60.0)
	var at := g.wake()
	check(is_equal_approx(at[0].x, 5.5) and at[1].x < 5.0 and at[2].x < at[1].x and at[2].x > 3.2, "two points trail after: %s" % [at])
	check(g.stir > 0.95, "and it stirs: %.2f" % g.stir)
	for i in 600:
		g.wade(1.0 / 60.0)
	check(g.stir < 0.002 and g.wake()[2].distance_to(hero.position) < 0.01, "and comes to rest")
	hero.free()
	g.wade(0.016)
	g.get_parent().free()


func test_the_hero_wades_through_it() -> void:
	var m := await start()
	await frames(3)
	check(m.world.grass.hero == m.player, "the grass knows who walks through it")
	await stop(m)


func test_on_the_card() -> void:
	if DisplayServer.get_name() == "headless":
		print("  no screen: the card is not asked")
		check(true, "")
		return
	# the shader's own dice, cut out of it
	var text := (load("res://shaders/look/grass.gdshader") as Shader).code
	var from := text.find("uvec3 gf_hash")
	var cut := text.substr(from, text.find("}", text.find("vec3 gf_rand")) + 1 - from)
	var ask := ", ".join(DICE.map(func(d: Array) -> String: return "ivec3(%d, %d, %d)" % [d[0], d[1], d[2]]))
	var s := Shader.new()
	s.code = "shader_type canvas_item;\nrender_mode unshaded;\nconst ivec3 ASK[%d] = { %s };\n%s\nvoid fragment() { ivec3 a = ASK[int(UV.x * %d.0)]; COLOR = vec4(gf_rand(a.xy, a.z), 1.0); }" % [DICE.size(), ask, cut, DICE.size()]
	var box := SubViewport.new()
	box.size = Vector2i(DICE.size(), 2)
	box.use_hdr_2d = true
	box.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	var rect := ColorRect.new()
	rect.size = box.size
	rect.material = ShaderMaterial.new()
	(rect.material as ShaderMaterial).shader = s
	box.add_child(rect)
	add_child(box)
	for i in 3:
		await RenderingServer.frame_post_draw
	var got := box.get_texture().get_image()
	for i in DICE.size():
		var c := got.get_pixel(i, 0)
		check(Vector3(c.r, c.g, c.b).distance_to(Vector3(DICE[i][3], DICE[i][4], DICE[i][5])) < 0.002, "the card throws %s for %s" % [c, DICE[i]])
	box.free()
	# what the engine itself counts when there is nothing but the sward
	var was := Settings.preset_name()
	var g := await _alone()
	var cam := Camera3D.new()
	g.get_parent().add_child(cam)
	cam.make_current()
	for preset: String in Grass.PRESETS:
		Settings.put("preset", preset)
		for view: String in SEEN:
			_stand(cam, view)
			await _step(g, cam.global_position)
			var with := await _counted(g.get_parent())
			g.visible = false
			var seen := with - await _counted(g.get_parent())
			g.visible = true
			var want := _cost(g, cam)
			print("BENCH card %s, %s: %d draws, %d triangles" % [preset, view, seen.x, seen.y])
			check(seen == want, "%s, %s: the engine counts %s, the test %s" % [preset, view, seen, want])
	Settings.put("preset", was)
	g.get_parent().free()


## gfRand of the original, in whole numbers of 32 bits.
func _dice(metre: Vector2i, n: int) -> Vector3:
	const ALL := 0xffffffff
	var v: Array[int] = [metre.x + 32768, metre.y + 32768, n]
	for i in 3:
		v[i] = (v[i] * 1664525 + 1013904223) & ALL
	for round_ in 2:
		for i in 3:
			v[i] = (v[i] + ((v[(i + 1) % 3] * v[(i + 2) % 3]) & ALL)) & ALL
		if round_ == 0:
			for i in 3:
				v[i] ^= v[i] >> 16
	return Vector3(v[0], v[1], v[2]) / 4294967295.0


func _plants() -> Array:
	return (load("res://art/world/land.json") as JSON).data.plants


## Metre of the set -> how many blades are laid on it.
func _on_metres(laid: Dictionary) -> Dictionary:
	var out := {}
	for what: String in ["near", "far"]:
		var at: PackedFloat32Array = laid[what]
		for i in range(0, at.size(), 4):
			var size := int(at[i + 3])
			var blades: int = laid.fine if what == "near" else Grass.PATCH
			for m in size * size:
				var c := Vector2i(int(at[i]) + m % size, int(at[i + 1]) + m / size)
				check(int(at[i + 2]) == out.get(c, 0), "the numbers of a metre's blades follow on: %d after %d" % [at[i + 2], out.get(c, 0)])
				out[c] = int(at[i + 2]) + blades / (size * size)
	return out


## Which metre of the set stands on a metre beside the eye's when it looks along `look`: the shader's mirrors, undone.
func _in_set(m: Vector2i, look: Vector3) -> Vector2i:
	var q := m * Vector2i(-1 if look.x < 0.0 else 1, -1 if look.z < 0.0 else 1)
	return Vector2i(q.y, q.x) if absf(look.z) > absf(look.x) else q


func _alone() -> Grass:
	var picture := SubViewport.new()
	picture.size = Vector2i(1280, 720) # as wide as a television, which the window of a test is not
	picture.own_world_3d = true
	picture.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	add_child(picture)
	var g := Grass.new()
	g.shape = WildsShape.new()
	picture.add_child(g)
	await get_tree().process_frame
	return g


func _step(g: Grass, eye: Vector3) -> void:
	for i in 400:
		g.step(Vector2(eye.x, eye.z))
		if g.is_settled():
			break
		OS.delay_msec(2)
	check(g.is_settled(), "settles at %s" % eye)


func _stand(cam: Camera3D, view: String) -> void:
	var v: Array = VIEWS[view]
	cam.fov = 62.0
	cam.far = 1200.0
	cam.look_at_from_position(GameData.from_web(v[0], v[2]) + Vector3(0, v[1], 0), GameData.from_web(v[3], v[5]) + Vector3(0, v[4], 0))


## Draws and triangles that pass the engine's own test: a box is left out when it lies wholly beyond one side of the picture.
func _cost(g: Grass, cam: Camera3D) -> Vector2i:
	var out := Vector2i.ZERO
	var sides := cam.get_frustum()
	for n: MultiMeshInstance3D in g.get_children():
		var box := n.global_transform * n.custom_aabb
		if n.visible and sides.all(func(p: Plane) -> bool: return p.distance_to(box.get_support(-p.normal)) < 0.0):
			out += Vector2i(1, n.multimesh.instance_count * (n.multimesh.mesh as ArrayMesh).surface_get_array_index_len(0) / 3)
	return out


## Draws and triangles of a picture as the engine itself counts them.
func _counted(picture: SubViewport) -> Vector2i:
	for i in 3:
		await RenderingServer.frame_post_draw
	var id := picture.get_viewport_rid()
	var kind := RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE
	return Vector2i(RenderingServer.viewport_get_render_info(id, kind, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME),
		RenderingServer.viewport_get_render_info(id, kind, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME))
