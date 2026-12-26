extends Node
## The deep: the same rock from the same seed, ores where they belong, digging, laying, saving, sharing, streaming, and
## a hero who digs in it. With a folder after `--` it also takes pictures (needs a screen or xvfb).

var _checks := 0
var _failed := 0


func ok(what: String, good: bool, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL ", what, "  ", seen)


func _ready() -> void:
	Main.saving = false
	SaveGame.folder = "user://test_deep_%d" % OS.get_process_id()
	await get_tree().process_frame
	Settings.file = SaveGame.folder.path_join("settings.json") # never the player's own
	DirAccess.make_dir_recursive_absolute(SaveGame.folder)
	Settings.put("preset", "performance") # Series S and Low: the budget to keep
	rock()
	ores()
	dig_and_lay()
	saves()
	sharing()
	seams()
	bench()
	await play()
	for f in DirAccess.get_files_at(SaveGame.folder):
		DirAccess.remove_absolute(SaveGame.folder.path_join(f))
	DirAccess.remove_absolute(SaveGame.folder)
	print("mining: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)


func rock() -> void:
	var a := DeepField.new(77)
	var b := DeepField.new(77)
	var other := DeepField.new(78)
	var spots: Array[Vector3i] = [Vector3i(0, -1, 0), Vector3i(-3, -5, 2), Vector3i(4, -9, -4), Vector3i(-32, -15, 31)]
	for c in spots:
		a.chunk(c)
	spots.reverse()
	var differs := false
	for c in spots:
		ok("one seed, one rock, in any order %s" % c, a.chunk(c).density == b.chunk(c).density and a.chunk(c).material == b.chunk(c).material)
		differs = differs or a.chunk(c).material != other.chunk(c).material
	ok("another seed, other rock", differs)
	# pinned, so nobody changes the rock under a save without raising DeepRock.SHAPE
	var h := HashingContext.new()
	h.start(HashingContext.HASH_SHA256)
	for c in [Vector3i(0, -1, 0), Vector3i(-3, -5, 2), Vector3i(4, -9, -4)]:
		h.update(a.chunk(c).material)
	var print_ := h.finish().hex_encode().left(16)
	ok("shape 1 is still shape 1", DeepRock.SHAPE != 1 or print_ == "b44d7b7a3e5ef29d", print_)
	ok("the shaft ends in the open", a.density_at(DeepRock.LANDING) < DeepRock.SURFACE)
	ok("beyond the sides is footing", a.material_at(Vector3i(DeepRock.REACH + 5, -20, 0)) == DeepRock.BEDROCK)
	ok("the roof does not break", not a.dig(Vector3(0, -0.5, 0), 0.6, 9).changed)
	ok("nor the floor", not a.dig(Vector3(0, -DeepRock.DEPTH * 0.5 + 0.5, 0), 0.6, 9).changed)


## Counts every layer's ores over a wide sample.
func ores() -> void:
	var noise := DeepRock.noises(5)
	for l in DeepRock.LAYERS.size():
		var seen := {}
		var open := 0
		var total := 0
		for i in 40:
			# the middle chunk of the layer's three, clear of its ragged edges
			var c := Vector3i((i % 8) * 3 - 12, -2 - 3 * l, (i / 8) * 3 + 4)
			var g := DeepRock.grow(5, noise, c)
			total += DeepRock.POINTS
			for k in DeepRock.POINTS:
				if g.density[k] < DeepRock.SURFACE:
					open += 1
				else:
					seen[g.material[k]] = int(seen.get(g.material[k], 0)) + 1
		var mine: Array = DeepRock.LAYERS[l].ores.map(func(o: Array) -> int: return o[0])
		var ore := 0
		for m: int in seen:
			if m != DeepRock.STONE and m != DeepRock.SOIL:
				ore += seen[m]
				ok("%s belongs in layer %d" % [m, l], m in mine)
		for m: int in mine:
			ok("layer %d has %s" % [l, DeepRock.ORE[m]], seen.has(m))
		var rich := 100.0 * ore / total
		var hollow := 100.0 * open / total
		print("%s: %.1f%% ore, %.1f%% open" % [DeepRock.LAYERS[l].name, rich, hollow])
		ok("layer %d is worth digging and still mostly rock" % l, rich > 1.5 and rich < 20.0, rich)
		ok("layer %d has caves and is not one" % l, hollow > 1.0 and hollow < 35.0, hollow)
	for m: int in DeepRock.ORE:
		var row: Dictionary = GameData.ores[DeepRock.ORE[m]]
		ok("%s is a real item" % row.item, not GameData.item(row.item).is_empty())
		ok("%s wants its pick" % DeepRock.ORE[m], DeepRock.bite(m, int(row.tier) - 1) == 0.0 and DeepRock.bite(m, int(row.tier)) > 0.0)
		ok("%s shines if ores.json says so" % DeepRock.ORE[m], (m in DeepRock.GLOWS) == bool(row.get("glow", false)))


func dig_and_lay() -> void:
	var f := DeepField.new(9)
	var at := Vector3(40, -30, 40)
	var got := 0
	for i in 12:
		for n: int in f.dig(at, 1.5, 9).drops.values():
			got += n
	ok("digging pays", got > 0, got)
	ok("and opens the rock", f.density_at(Vector3i(at / DeepRock.CELL)) < DeepRock.SURFACE)
	# lay stone and win it back, over and over: there must never be more than was laid
	# (first clear the ball right out, so no native rock is left in it to be counted)
	while f.dig(at, 1.5, 9).changed:
		pass
	f.spare.clear()
	var laid := 0
	var won := 0
	for i in 12:
		if f.lay(at).changed:
			laid += 1
		while true:
			var d := f.dig(at, 1.5, 9)
			won += int(d.drops.get("mat_stone", 0))
			if not d.changed:
				break
	ok("stone can be laid", laid > 0)
	ok("laying makes no stone from nothing", won <= laid, "%d laid, %d won" % [laid, won])
	var body := AABB(at - Vector3.ONE * 3, Vector3.ONE * 6)
	ok("nothing is laid where a body stands", not f.lay(at, body).changed)


func _worked(world_seed: int) -> DeepField:
	var f := DeepField.new(world_seed)
	for i in 10:
		f.dig(Vector3(-8.0 + i * 1.7, -7.9 - i * 0.6, 0.1), 0.95, 9)
	f.lay(Vector3(-8, -7.9, 0.1))
	return f


func saves() -> void:
	var f := _worked(31)
	var text := JSON.stringify(f.to_data())
	var g := DeepField.new(1)
	ok("a save loads", g.from_data(JSON.parse_string(text)))
	ok("with the seed", g.world_seed == 31)
	ok("and writes the same again", JSON.stringify(g.to_data()) == text)
	for c: Vector3i in f.edits:
		ok("the same rock after loading", g.chunk(c).density == f.chunk(c).density and g.chunk(c).material == f.chunk(c).material)
		g.forget(c)
		ok("and after walking away and back", g.chunk(c).density == f.chunk(c).density)
	print("save: %d changed points in %d bytes" % [f.edited(), text.length()])
	var d: Dictionary = JSON.parse_string(text)
	d.shape = 999
	ok("another shape is refused, whole", not g.from_data(d) and g.edits.is_empty())
	d = JSON.parse_string(text)
	d.bytes = int(d.bytes) + 4
	ok("a damaged one is refused, whole", not g.from_data(d) and g.edits.is_empty())
	ok("an empty one is refused", not g.from_data({}))


func sharing() -> void:
	var host := DeepField.new(12)
	var guest := DeepField.new(12)
	var at := Vector3(20, -40, 20)
	guest.chunk(DeepRock.chunk_of(Vector3i(at / DeepRock.CELL)))
	for i in 6:
		ok("a guest takes the host's cells", guest.apply(host.dig(at, 1.2, 9).cells))
	guest.apply(host.lay(at).cells)
	ok("host and guest agree", guest.to_data().cells == host.to_data().cells and guest.density_at(Vector3i(at / DeepRock.CELL)) == host.density_at(Vector3i(at / DeepRock.CELL)))
	var before := guest.edited()
	for bad: Dictionary in [{Vector3i(0, 5, 0): {0: 0}}, {Vector3i(1, -3, 1): {9999: 0}}, {Vector3i(1, -3, 1): {0: 200 << 8}}, {Vector3i(1, -1, 1): {0xf00: 0}}]:
		ok("nonsense from the net is refused", not guest.apply(bad))
	ok("and changes nothing", guest.edited() == before)


## Every open edge of one chunk's mesh lies on its side, where the next chunk goes on.
func seams() -> void:
	var f := DeepField.new(3)
	var a := _draw(f, Vector3i(0, -1, 0))
	var b := _draw(f, Vector3i(-1, -1, 0))
	ok("the first chamber is drawn", not a.is_empty() and not b.is_empty())
	var theirs := {}
	for v: Vector3 in b.arrays[Mesh.ARRAY_VERTEX]:
		theirs[(v + Vector3(-8, 0, 0)).snappedf(0.001)] = true
	var met := 0
	var missed := 0
	for v: Vector3 in a.arrays[Mesh.ARRAY_VERTEX]:
		if v.x < DeepRock.CELL: # the cells both of them hold
			if theirs.has(v.snappedf(0.001)):
				met += 1
			else:
				missed += 1
	ok("two chunks meet without a gap", met > 0 and missed == 0, "%d met, %d missed" % [met, missed])


func _draw(f: DeepField, c: Vector3i) -> Dictionary:
	var around: Array = []
	for y in 3:
		for z in 3:
			for x in 3:
				var n := f.chunk(c + Vector3i(x - 1, y - 1, z - 1))
				around.append([n.density, n.material])
	return DeepWindow.cut(c, around).draw()


## Numbers for this machine only. No console was measured.
func bench() -> void:
	var noise := DeepRock.noises(8)
	var t := Time.get_ticks_usec()
	for i in 30:
		DeepRock.grow(8, noise, Vector3i(i, -4 - i % 10, 0))
	var grow := (Time.get_ticks_usec() - t) / 30000.0
	var f := DeepField.new(8)
	for i in 4:
		_draw(f, Vector3i(i - 2, -1, 0))
	t = Time.get_ticks_usec()
	for i in 12:
		_draw(f, Vector3i(i % 4 - 2, -1, 0))
	var draw := (Time.get_ticks_usec() - t) / 12000.0
	t = Time.get_ticks_usec()
	for i in 50:
		f.dig(Vector3(-6.0 + i * 0.3, -9, 0), 0.95, 9)
	print("bench (this machine): grow %.1f ms and draw %.1f ms a chunk, on threads; one swing %.2f ms" % [grow, draw, (Time.get_ticks_usec() - t) / 50000.0])


func steps(n: int) -> void:
	for i in n:
		await get_tree().physics_frame


func settle(m: Delve) -> bool:
	for i in 20000:
		await get_tree().physics_frame
		if m.player.is_physics_processing() and m.site._tasks.is_empty() and m.site._done.is_empty() and m.site._busy.is_empty() and m.site._dirty.is_empty():
			return true
		if DisplayServer.get_name() == "headless":
			OS.delay_msec(1) # the threads need real time; this clock runs faster
	return false


func play() -> void:
	var m := (load("res://scenes/deep.tscn") as PackedScene).instantiate() as Delve
	add_child(m)
	m._open(DeepField.new(4))
	var p := m.player as Delver
	p.global_position = p.home
	ok("the rock is drawn", await settle(m))
	await steps(60)
	ok("the hero stands on it", p.is_on_floor() and p.global_position.distance_to(p.home) < 2.0, p.global_position - p.home)
	var bodies := 0
	var tris := 0
	for b: Variant in m.site._shown.values():
		if b:
			bodies += 1
			tris += ((b as Node).get_node("View") as MeshInstance3D).mesh.surface_get_array_index_len(0) / 3
	print("drawn round the shaft on %s: %d chunks, %d triangles before culling; a hand-over to the main thread %.1f ms, dearest %.1f" % [Settings.preset_name(), bodies, tris, m.site.apply_ms_sum / maxi(1, m.site.applied), m.site.worst_apply_ms])
	ok("within the Low budget: 120 draws, 250k triangles", bodies <= 120 and tris <= 250000, "%d, %d" % [bodies, tris])
	await _picture("1_shaft", m)

	p.swap()
	ok("a pick in hand", p.holding_pick())
	p.set_first_person(true)
	p.look(0, -0.5)
	var from := p.global_position
	Pad.send("attack", true)
	Input.action_press("move_forward", 0.6)
	for i in 60 * 25:
		p.yaw.rotation.y = 0.45 * sin(i * 0.012)
		await get_tree().physics_frame
		if DisplayServer.get_name() == "headless" and not (m.site._tasks.is_empty() and m.site._dirty.is_empty()):
			OS.delay_msec(15) # the pace of play while rock is drawn, or the pick strikes what has long gone
	Input.action_release("move_forward")
	Pad.send("attack", false)
	await settle(m)
	ok("the pick digs", m.site.field.edited() > 100, m.site.field.edited())
	ok("and the tunnel can be walked", from.distance_to(p.global_position) > 4.0, from.distance_to(p.global_position))
	ok("stone in the bag", p.bag.count_of("mat_stone") > 0, p.bag.to_data())
	await _picture("2_tunnel", m)

	await steps(40)
	var had := p.bag.count_of("mat_stone")
	for i in 16:
		p.yaw.rotation.y = i * TAU / 16
		await steps(2)
		if p.lay_stone():
			break
	ok("one stone laid costs one stone", p.bag.count_of("mat_stone") == had - 1, "%d -> %d" % [had, p.bag.count_of("mat_stone")])
	await settle(m)
	await _picture("3_laid", m)

	ok("saved", m.save() == OK)
	var at := p.global_position
	var cells: String = m.site.field.to_data().cells
	m.queue_free()
	await steps(3)
	Main.saving = true
	m = (load("res://scenes/deep.tscn") as PackedScene).instantiate() as Delve
	add_child(m)
	Main.saving = false
	ok("the same digging after coming back", m.site.field.to_data().cells == cells)
	await settle(m)
	await steps(30)
	ok("and the hero where they stood", m.player.global_position.distance_to(at) < 1.0, m.player.global_position - at)
	ok("no journey's save was touched", not FileAccess.file_exists(SaveGame.path(1)))

	# every layer can be stood in, and pictures of each
	for l in range(1, 5):
		var spot := _hollow(m.site.field, l)
		m.player.global_position = m.site.to_global(Vector3(spot) * DeepRock.CELL)
		ok("layer %d is drawn when reached" % l, await settle(m))
		await steps(60)
		ok("and holds the hero", m.site.layer_at(m.player.global_position) >= l and m.site.depth_of(m.player.global_position) < 120.0, m.site.depth_of(m.player.global_position))
		await _picture("4_layer_%d" % (l + 1), m)
	m.queue_free()
	await steps(3)


## An open place in a layer with a floor close under it.
func _hollow(f: DeepField, layer: int) -> Vector3i:
	for i in 4000:
		var p := Vector3i((i * 7) % 160 - 80, -10 - layer * DeepRock.LAYER_POINTS - (i % 30), (i * 13) % 160 - 80)
		if range(0, 5).all(func(k: int) -> bool: return f.density_at(p + Vector3i(0, k, 0)) < DeepRock.SURFACE) and f.density_at(p - Vector3i(0, 2, 0)) >= DeepRock.SURFACE:
			return p
	return DeepRock.LANDING


func _picture(called: String, _m: Delve) -> void:
	var where := OS.get_cmdline_user_args()
	if where.is_empty() or DisplayServer.get_name() == "headless":
		return
	for i in 4:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(where[0].path_join(called + ".png"))
	print(called, "  draw calls ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), ", triangles ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME))
