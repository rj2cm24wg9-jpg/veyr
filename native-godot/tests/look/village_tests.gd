extends "res://tests/play_tests.gd"
## Hearthfen's lamplight, smoke, painted boards and surfaces against the browser game, as far as a machine without a screen
## can tell. The numbers wanted here are read off web/src/game: world/hearthfen-lanterns.ts, world/village-kit.ts,
## engine/home-windows.ts, Game.ts.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/look/village_tests.tscn

const NOTICE := 0.0
const OWN := 0.2
## The homes: x, z, width, depth, turn on the browser game's map, the middle of the door along the front, and which home it is.
const HOMES := [
	[-12, -13, 6.2, 4.6, PI / 2 + 0.25, 1.2, 1], [-11.5, 10, 7, 5, PI / 2 - 0.08, 0.0, 2], [-18.5, -1, 5.4, 4.4, PI / 2 + 0.15, 0.0, 3],
	[-19, 16.5, 6, 4.6, PI / 2 + 0.55, 0.0, 4], [14.5, -7, 6, 4.8, -PI / 2 - 0.12, 0.0, 5], [20.5, 7.5, 5.2, 4.4, -PI / 2 + 0.3, 0.0, 6],
	[12, 19.5, 5.6, 4.4, PI + 0.2, 0.0, 8], [-8.5, 23, 4.2, 3.8, PI - 0.4, 0.0, 9],
]
const OUTWARD := [5, 3, 2, 6, 4, 8, 9] ## the neighbours, nearest the noticeboard first
const POSTS := [[3.5, -18], [-1.8, -8], [3.4, 1.5], [-1.6, 13], [3.6, 22], [8, 3.5], [22, 3.2], [-6, -2]]


func _notes() -> Dictionary:
	return (load("res://art/world/village.json") as JSON).data


func _turn(home: int) -> float:
	return OWN if home == 1 else 0.44 + 0.56 * OUTWARD.find(home) / 6.0


## Every glow of the original is here at its place, with its own size and colour, and knows when it is lit.
func test_every_glow_is_the_originals() -> void:
	var glows: Array = _notes().glows # x, y, z, size, colour, turn (-1 for none), its lamp in the round (-1 for none)
	var of := func(size: float, colour: String) -> Array: return glows.filter(func(g: Array) -> bool: return is_equal_approx(g[3], size) and g[4] == colour)
	var posts: Array = of.call(4.0, "ffb060")
	check(posts.size() == 8 and posts.all(func(g: Array) -> bool: return g[5] < 0.0 and g[6] >= 0.0), "eight lamp posts: %d" % posts.size())
	for p: Array in POSTS:
		check(posts.any(func(g: Array) -> bool: return Vector2(g[0], g[2]).distance_to(Vector2(-p[0], -p[1])) < 0.7), "a post at %s glows" % [p])
	var hung: Array = of.call(3.0, "ffb060")
	check(hung.size() == 8 and hung.all(func(g: Array) -> bool: return g[5] < 0.0 and g[6] >= 0.0), "eight lanterns that hang: %d" % hung.size())
	var forge: Array = of.call(6.0, "ff7a30")
	check(forge.size() == 1 and forge[0][5] < 0.0 and forge[0][6] < 0.0, "the forge glows at all hours")
	var board: Array = of.call(2.6, "ffa040")
	check(board.size() == 1 and board[0][5] == NOTICE, "the noticeboard's lantern is the evening's first")
	var panes: Array = of.call(2.2, "ffa040")
	for h: Array in HOMES:
		var at := GameData.from_web(h[0], h[1])
		var own := panes.filter(func(g: Array) -> bool: return Vector2(g[0], g[2]).distance_to(Vector2(at.x, at.z)) < Vector2(h[2], h[3]).length() / 2.0 + 0.3)
		var windows := 1
		for side: float in [-1.0, 1.0]:
			windows += int(absf(side * (h[2] / 2.0 - 1.1) - h[5]) >= 1.25)
		check(own.size() >= windows, "home %d has %d windows that glow, %d wanted" % [h[6], own.size(), windows])
		for g: Array in own:
			check(absf(g[5] - _turn(h[6])) < 0.001, "home %d is lit at %f, it should be %f" % [h[6], g[5], _turn(h[6])])
	check(glows.size() == 8 + 8 + 1 + 1 + panes.size(), "and nothing else glows: %d" % glows.size())


## Its own tests, said again: web/src/game/world/hearthfen-lanterns.test.ts.
func test_the_lamps_are_lit_one_after_another() -> void:
	var r := LanternRound.new(8)
	var had := 0
	for i in 101:
		r.step(i / 100.0, 0.05)
		var n := r.lit.count(1)
		check(n >= had and n - had <= 1, "one at a time: %d after %d" % [n, had])
		had = n
	same(had, 8, "all are lit by night")
	var order: Array[int] = []
	for i in range(1000, -1, -1):
		var was := r.lit.duplicate()
		r.step(i / 1000.0, 0.05)
		for k in 8:
			if was[k] and not r.lit[k]:
				order.append(k)
	same(order, [7, 6, 5, 4, 3, 2, 1, 0] as Array[int], "at dawn the last lit goes out first")
	for i in 40:
		r.step(0.0, 0.05)
	check(Array(r.level).all(func(v: float) -> bool: return v == 0.0), "by day none has a flame: %s" % [r.level])
	var late := LanternRound.new(3)
	late.step(1.0, 0.016)
	same(Array(late.level), [1.0, 1.0, 1.0], "they burn already for one who comes by night")
	var one := LanternRound.new(9)
	var two := LanternRound.new(9)
	for i in 134:
		one.step(minf(0.4, i * 0.003), 0.016)
	for i in 9:
		two.step(minf(0.4, i * 0.05), 0.1)
	same(one.lit, two.lit, "two players see the same round, however their frames fall")
	r = LanternRound.new(2)
	r.step(0.0, 0.1)
	r.step(0.1, 0.45)
	check(absf(r.level[0] - 0.5) < 0.001 and r.level[1] == 0.0, "a flame takes 0.9 s to grow: %s" % [r.level])
	check(absf(LanternRound.due(0, 16) - 0.09) < 1e-6 and absf(LanternRound.due(15, 16) - 0.18) < 1e-6, "between the noticeboard's lantern and your own window")


## The round goes from Corrin's stall always to the nearest one still dark.
func test_the_round_starts_at_the_stall() -> void:
	var lamps: Array = _notes().lamps # x, y, z, and whether it hangs within reach
	same(lamps.size(), 16, "lamps")
	same(lamps.filter(func(p: Array) -> bool: return p[3] == 1.0).size(), 8, "that hang")
	var at := Vector2(-6.4, 4.5) # the stall
	for i in lamps.size():
		var here := Vector2(lamps[i][0], lamps[i][2])
		var near := lamps.slice(i).map(func(p: Array) -> float: return Vector2(p[0], p[2]).distance_to(at))
		check(absf(near.min() - here.distance_to(at)) < 0.02, "lamp %d is the nearest one left: %.2f m, one is at %.2f" % [i, here.distance_to(at), near.min()])
		at = here
	for g: Array in _notes().glows:
		if g[6] >= 0.0:
			var p: Array = lamps[int(g[6])]
			check(Vector3(g[0], g[1], g[2]).distance_to(Vector3(p[0], p[1], p[2])) < 0.02, "a glow belongs to the lamp it is round")


## By day no lamp has a flame, a glow or a light; after dark all have; and each flickers as the original's do.
func test_lamps_burn_by_night_only() -> void:
	var m: Main = await start()
	var look: VillageLook = m.world.find_children("*", "VillageLook", true, false)[0]
	var round_: LanternRound = look.lamplight.lamps
	Game.hour = 13.0
	await frames(90)
	check(round_.lit.count(1) == 0 and Array(round_.level).all(func(v: float) -> bool: return v == 0.0), "at noon none burns: %s" % [round_.level])
	check(look.lamplight.lights.all(func(l: OmniLight3D) -> bool: return not l.visible), "nor throws light")
	check(look.fires.all(func(l: OmniLight3D) -> bool: return l.visible and l.light_energy > 0.0), "the forge does")
	Game.hour = 22.0
	await frames(75) # a flame takes 0.9 s to grow
	same(round_.lit.count(1), 16, "at ten at night they all burn")
	var least := INF
	var most := 0.0
	for i in 60:
		await frames(1)
		for l in look.lamplight.lights:
			check(l.visible and l.light_energy * PI > 7.05 and l.light_energy * PI < 9.95, "a lamp gives %.2f" % (l.light_energy * PI))
			least = minf(least, l.light_energy)
			most = maxf(most, l.light_energy)
	check(most > least * 1.1, "and flickers: %.2f to %.2f" % [least, most])
	check(look.lamplight.lights.all(func(l: OmniLight3D) -> bool: return is_equal_approx(l.omni_attenuation, 1.6) and is_equal_approx(l.omni_range, 12.0)), "with the original's fall-off")
	await stop(m)


## The forge is lit twice there: by the pool of near lights, and by the flame itself, low and high.
func test_the_forge_lights_its_roof() -> void:
	var w := await _village()
	var look: VillageLook = w.find_child("VillageLook", false, false)
	var at: Array = _notes().fires[0]
	var own := look.fires.map(func(l: OmniLight3D) -> Array: return [snappedf(l.position.y - at[1], 0.01), l.light_color.to_html(false), snappedf(l.omni_attenuation, 0.01)])
	own.sort()
	same(own, [[0.0, "ff8a40", 1.6], [0.32, "ff8f45", 2.0], [0.54, "ff9a50", 2.0]], "its three lights")
	w.free()


## Painted boards and papers are a thing of their own there: no shadow falls on them, whatever stands before the sun.
func test_the_signs_take_the_sun() -> void:
	var w := await _village()
	var signs := w.find_child("Signs", true, false) as MeshInstance3D
	check(signs != null, "they are one shape")
	if signs == null:
		return
	var code := (signs.material_override as ShaderMaterial).shader.code
	check(code.contains("shadows_disabled") and signs.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_ON, "lit where they hang, and they throw shadows")
	for k: String in Look.shapes("village"):
		if k.begins_with("hearthfen_"):
			var what: PackedVector2Array = Look.mesh("village", k).surface_get_arrays(0)[Mesh.ARRAY_TEX_UV2]
			check(not Array(what).any(func(v: Vector2) -> bool: return roundi(v.x) == 15), k + " has no painted board in it")
	# what Corrin is after changes by the calendar: hide on even days, copper on odd ones
	var want: float = (signs.material_override as ShaderMaterial).get_shader_parameter("copper")
	same(want, float(int(Time.get_unix_time_from_system() / 86400.0) % 2), "the board names today's want")
	var sheet := (load("res://art/look/signs.png") as Texture2D).get_image()
	sheet.decompress()
	var differ := 0
	for y in range(20, 60, 2):
		for x in range(12, 134, 2):
			differ += int(sheet.get_pixel(876 + x, 512 + 50 + y).get_luminance() > 0.5) ^ int(sheet.get_pixel(148 + x, 640 + 50 + y).get_luminance() > 0.5)
	check(differ > 60, "both wants are painted: they differ at %d points" % differ)
	w.free()


## The Second Bell's things are SecondBell's own: the village draws the bell's frame and the cut rope, and nothing in the places
## where the bell swings, her table is laid, the chalk hand shows or the lid lies.
func test_the_storys_things_stand_once() -> void:
	var m: Main = await start()
	var set_: Dictionary = GameData.story.set
	var spot := func(p: Array) -> Vector3: return GameData.from_web(p[0], p[2]) + Vector3(0, p[1], 0)
	var bell: Vector3 = spot.call(set_.bell)
	var table := GameData.from_web(set_.table[0], set_.table[1]) + Vector3(0, 0.76, 0)
	var round_ := {"bell": [bell + Vector3(0, -0.5, 0), 0.3], "table": [table, 0.3], "lid": [m.world.lid, 0.4]}
	var frame := 0
	for n: Node in m.world.find_child("VillageLook", true, false).get_children():
		if n is MeshInstance3D:
			for v: Vector3 in n.global_transform * (n.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX] as PackedVector3Array):
				frame += int(Vector2(v.x - bell.x, v.z - bell.z).length() < 1.8)
				for k: String in round_:
					if v.distance_to(round_[k][0]) < round_[k][1]:
						check(false, "the village has a corner of the %s at %s" % [k, v])
	check(frame > 100, "the bell hangs in a frame: %d corners" % frame)
	var tale: SecondBell = m.find_children("*", "SecondBell", true, false)[0]
	check(not tale._parts.has("frame"), "the story brings no second frame")
	check(tale._bell.visible and tale._bell.global_position.distance_to(bell) < 0.05, "and hangs the bell in it")
	for post: Array in set_.posts:
		check(_solid(m, GameData.from_web(post[0], post[1]) + Vector3(0, 0.6, 0), 0.05), "the bell is solid")
	# the wife's table stands before her own house, turned with it, and there is room for her behind it
	var home := GameData.from_web(-18.5, -1.0) + Basis(Vector3.UP, PI / 2 + 0.15 + PI) * Vector3(-1.6, 0.5, 4.2)
	check(home.distance_to(Vector3(table.x, 0.5, table.z)) < 0.05 and _solid(m, home, 0.2), "her table is solid")
	var laid: MeshInstance3D = tale._parts.laid_table
	var seen := 0
	for v: Vector3 in laid.global_transform * (laid.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX] as PackedVector3Array):
		seen += int(Vector2(v.x - home.x, v.z - home.z).length() < 0.8 and v.y > 0.7 and v.y < 1.05)
	check(laid.visible and seen > 60, "her table is laid: %d points on it" % seen)
	check(m.world.wife.distance_to(home) < 1.7, "she stands at it, %.2f m from its middle" % m.world.wife.distance_to(home))
	await stop(m)


## What a thing is made of decides how it is drawn: scans for walls, roofs and wood; none for what is plain, of cloth or of iron.
func test_things_are_made_of_what_they_were() -> void:
	const PLAIN := 9
	const METAL := 10
	const CLOTH := 11
	const GLASS := 12
	const LANTERN := 13
	var seen := {}
	var turns := {}
	var hung := {}
	for k: String in Look.shapes("village"):
		if not k.begins_with("hearthfen_"):
			continue
		var a := Look.mesh("village", k).surface_get_arrays(0)
		var what: PackedVector2Array = a[Mesh.ARRAY_TEX_UV2]
		for v in what:
			var kind := roundi(v.x)
			seen[kind] = seen.get(kind, 0) + 1
			if kind == GLASS:
				turns[snappedf(v.y, 0.001)] = true
			if kind == LANTERN:
				hung[roundi(v.y)] = true
	for kind: int in [0, 2, 3, 4, 5, 6, 7, 8, PLAIN, METAL, CLOTH, GLASS, LANTERN, 14]:
		check(seen.has(kind), "something is made of %d" % kind)
	check(not seen.has(15), "the painted sheet has its own")
	var want := {}
	for h: Array in HOMES:
		want[snappedf(_turn(h[6]), 0.001)] = true
	for t: float in want:
		check(turns.keys().any(func(v: float) -> bool: return absf(v - t) < 0.003), "a pane is lit at %.3f: %s" % [t, turns.keys()])
	check(turns.size() <= want.size() + 1, "each home lights its own panes only: %s" % [turns.keys()])
	check(hung.has(-1) and hung.has(0), "the posts' glass follows the sky, the noticeboard's its own hour")
	var round_ := hung.keys().filter(func(i: int) -> bool: return i > 0)
	check(round_.size() == 8 and round_.all(func(i: int) -> bool: return i >= 2 and i < 18), "each lantern that hangs knows its place in the round: %s" % [round_])
	for p: String in ["fabric_color", "fabric_relief"]:
		var t: TextureLayered = Look.fabric().get_shader_parameter(p)
		same(t.get_layers(), 9, p + " holds the scans and no more")


## A puff every 0.18 s from each of the eight chimneys, none older than 5.76 s: 32 at most. Each home's smoke knows its hour.
func test_the_chimneys_smoke_as_they_did() -> void:
	var w := await _village()
	var n := w.find_child("Smoke", true, false) as MultiMeshInstance3D
	same(n.multimesh.instance_count, 8 * 32, "puffs")
	var from: PackedVector4Array = (n.material_override as ShaderMaterial).get_shader_parameter("hearths")
	same(from.size(), 8, "chimneys")
	var homes := 0
	for h: Array in HOMES:
		if h[6] == 9:
			continue # no chimney
		var at := GameData.from_web(h[0], h[1])
		for c in from:
			if Vector2(c.x, c.z).distance_to(Vector2(at.x, at.z)) < 4.0:
				homes += 1
				check(absf(c.w - _turn(h[6])) < 0.001, "home %d builds its fire up at %f, it should be %f" % [h[6], c.w, _turn(h[6])])
	same(homes, 7, "homes with a chimney")
	check(Array(from).any(func(c: Vector4) -> bool: return c.w < 0.0), "the forge smokes the same all day")
	w.free()


func _village() -> Hearthfen:
	var w := Hearthfen.new()
	add_child(w)
	await frames(3)
	return w


func _solid(m: Main, at: Vector3, r: float) -> bool:
	var q := PhysicsShapeQueryParameters3D.new()
	var s := SphereShape3D.new()
	s.radius = r
	q.shape = s
	q.transform.origin = at
	return not m.get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty()


## The traveller's own light is the original's hand lantern (Game.ts, lantern): none by day, a little by night, all of it where there is no sky.
func test_the_travellers_own_light() -> void:
	var m: Main = await start()
	var l: HandLight = m.player.find_children("*", "HandLight", true, false)[0]
	same([l.light_color.to_html(false), l.omni_range, snappedf(l.omni_attenuation, 0.01), snappedf(l.position.y, 0.01), l.shadow_enabled], ["ffc890", 13.0, 1.3, 2.1, false], "its colour, reach, falling off and height")
	Game.hour = 13.0
	await frames(120)
	check(not l.visible, "none by day: %.3f" % l.light_energy)
	Game.hour = 23.0
	await frames(240)
	check(absf(l.light_energy - 7.0 * 0.45 / PI) < 0.02 and l.visible, "by night: %.3f" % l.light_energy)
	Game.hour = 13.0
	var deep := HandLight.new()
	deep.under = 1.0
	m.add_child(deep)
	await frames(240)
	check(absf(deep.light_energy - 7.0 / PI) < 0.03, "and under the ground at any hour: %.3f" % deep.light_energy)
