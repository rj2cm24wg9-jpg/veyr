extends Suite
## The hill: what a swing takes out of it, what it leaves standing, and what is found in it.


func test_dig_field() -> void:
	var f := DigField.new()
	var kinds := {}
	for i in f.density.size():
		if f.density[i] >= DigField.SURFACE:
			kinds[f.material[i]] = int(kinds.get(f.material[i], 0)) + 1
	for m: int in [DigField.SOIL, DigField.STONE, DigField.COPPER, DigField.COAL, DigField.IRON]:
		check(int(kinds.get(m, 0)) > 100, "the hill holds material %d (%s points)" % [m, kinds.get(m, 0)])
	same(DigField.bite(DigField.COPPER, 1), 0.0, "a knife does not break copper")
	check(DigField.bite(DigField.COPPER, 2) > 0.0, "a stone pick does")
	same(DigField.bite(DigField.IRON, 2), 0.0, "a stone pick does not break iron")
	var deep := Vector3(31, 0, 31) * DigField.CELL
	check(not f.dig(deep, 1.0, 9).changed, "the footing never breaks")
	var at := Vector3(31, 20, 31) * DigField.CELL
	var got := {}
	for i in 12:
		var r := f.dig(at, 1.2, 7)
		for id: String in r.drops:
			got[id] = int(got.get(id, 0)) + r.drops[id]
	same(f.at(Vector3i(31, 20, 31)), 0, "the middle is dug out")
	check(not got.is_empty(), "and gave something")
	var saved: Dictionary = JSON.parse_string(JSON.stringify(f.to_data()))
	var g := DigField.new()
	check(g.from_data(saved), "loads")
	check(g.density == f.density and g.spare == f.spare, "every point as it was left")
	saved.seed = 9
	check(not g.from_data(saved) and g.edits.is_empty(), "another hill's digging is not laid over this one")


func test_dig_mesh_is_whole() -> void:
	var f := DigField.new(Vector3i(24, 24, 24), 8, 5)
	f.dig(Vector3(6, 5, 6), 1.5, 9)
	var edges := {}
	var faces := 0
	var wrong := 0
	for cy in 2:
		for cz in 2:
			for cx in 2:
				var m := DigMesher.build(f, Vector3i(cx, cy, cz) * 16, 16)
				var v: PackedVector3Array = m.vertices
				var ix: PackedInt32Array = m.indices
				for i in range(0, ix.size(), 3):
					faces += 1
					var a := v[ix[i]]
					var b := v[ix[i + 1]]
					var c := v[ix[i + 2]]
					# Godot's front faces run clockwise, so the outward side is (c-a)x(b-a)
					var out := (c - a).cross(b - a)
					var n: Vector3 = m.normals[ix[i]] + m.normals[ix[i + 1]] + m.normals[ix[i + 2]]
					if out.length() > 0.0001 and out.normalized().dot(n.normalized()) < -0.2:
						wrong += 1
					for e: Array in [[a, b], [b, c], [c, a]]:
						var k := [(e[0] as Vector3).snappedf(0.001), (e[1] as Vector3).snappedf(0.001)]
						edges[k] = int(edges.get(k, 0)) + 1
	check(faces > 500, "%d faces" % faces)
	check(wrong * 100 < faces, "faces look outward (%d of %d do not)" % [wrong, faces])
	var open_edges := 0
	for k: Array in edges:
		# the outer sides at 0 are open by design; nothing further in may be
		var edge := (k[0] as Vector3).max(k[1])
		if minf(edge.x, minf(edge.y, edge.z)) > 0.0 and edges[k] != int(edges.get([k[1], k[0]], 0)):
			open_edges += 1
	same(open_edges, 0, "no holes, chunk joins included")


func test_mine_with_the_controller() -> void:
	var m := await start()
	var p := m.hero
	press(JOY_BUTTON_Y, true)
	await frames(3)
	press(JOY_BUTTON_Y, false)
	check(p.holding_pick(), "Y takes up the pick")
	# walk onto the hill from the village side, then dig in toward its middle
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	p.global_position = hill + Vector3(-11.5, 3.0, 0)
	p.face(Vector3.RIGHT)
	p.look(0, -0.15)
	await frames(40)
	var first := p.global_position
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	axis(JOY_AXIS_LEFT_Y, -0.6)
	var slowest := 0.0
	for i in 60 * 40:
		# sweep the aim from side to side, as anyone widening a tunnel does
		p.heading = PI / 2 + 0.5 * sin(i * 0.012)
		p.look(0, 0)
		await get_tree().physics_frame
		slowest = maxf(slowest, m.world.site.last_remesh_ms)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(5)
	check(m.world.site.field.edits.size() > 100, "RT digs (%d points changed)" % m.world.site.field.edits.size())
	check(Play.realm.bag.load_used() > 0, "and fills the pack: %s" % str(Play.realm.bag.to_data()))
	check(p.global_position.x - first.x > 3.0, "the tunnel can be walked into (%.1f m)" % (p.global_position.x - first.x))
	check(p.global_position.y > -10.0, "nobody fell through")
	print("     slowest chunk redraw: %.1f ms; dug up: %s" % [slowest, Play.realm.bag.to_data().slice(4).map(func(s: Dictionary) -> String: return "%s x%d" % [s.def, s.count])])
	await stop(m)


func test_way_out_of_a_pit() -> void:
	var m := await start()
	var p := m.hero
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	p.global_position = hill + Vector3(0, 9.5, 0)
	await frames(60)
	var top := p.global_position.y
	for i in 5:
		m.world.site.dig_at(p.global_position + Vector3(0, -0.1, 0), 1.0, 9)
	await frames(60)
	check(p.global_position.y < top - 0.6, "sank into the hole (%.2f)" % (top - p.global_position.y))
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(150)
	axis(JOY_AXIS_LEFT_Y, 0.0)
	var flat := Vector2(p.global_position.x - hill.x, p.global_position.z - hill.z).length()
	check(flat > 3.0, "walked out of it (%.1f m)" % flat)
	await stop(m)


func test_first_ore_is_answered() -> void:
	var m := await start()
	var f := m.world.site.field
	var at := Vector3i(-1, 0, 0)
	for i in f.density.size():
		if f.material[i] == DigField.COPPER and f.density[i] == 255:
			at = Vector3i(i % f.size.x, i / (f.size.x * f.size.z), (i / f.size.x) % f.size.z)
			break
	check(at.x >= 0, "there is copper")
	m.hero.swap()
	for i in 8:
		m.hero.mine(m.world.site.to_global(Vector3(at) * DigField.CELL), Vector3.UP)
	check(Play.realm.progress.beats.has("knocks"), "three knocks")
	same(await use_at(m.world.digging), "An old digging", "the old digging can be looked at")
	same(await use_at(m.world.lid), "Search the wheel ruts", "the lid is in the ruts")
	same(await use_at(m.world.wife + Vector3(1.5, 0, 0)), "Give her the lid", "she is the one to give it to")
	check(Play.realm.progress.beats.has("home"), "the lid comes home")
	await stop(m)


func test_a_poor_pick_says_so() -> void:
	var m := await start()
	var f := m.world.site.field
	var at := f.material.find(DigField.COAL)
	var p := Vector3i(at % f.size.x, at / (f.size.x * f.size.z), (at / f.size.x) % f.size.z)
	m.hero.swap()
	m.hero.mine(m.world.site.to_global(Vector3(p) * DigField.CELL), Vector3.ZERO)
	same(f.density[at], 255, "a stone pick leaves coal alone")
	check(m.systems.hud._line.text.contains("coal"), "and the game says why: " + m.systems.hud._line.text)
	await stop(m)
