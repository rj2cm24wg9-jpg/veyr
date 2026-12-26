extends "res://tests/caves/join_tests.gd"
## The web game's ore in the caves: every deposit stands on its cave's floor, leaves the ways free, is offered, worked and
## paid once.

const WIDE := 1.35


func _ready() -> void:
	Main.saving = false
	SaveGame.folder = "user://test_ore_%d" % OS.get_process_id()
	await get_tree().process_frame
	Settings.file = SaveGame.folder.path_join("settings.json") # never the player's own
	DirAccess.make_dir_recursive_absolute(SaveGame.folder)
	Settings.put("preset", "performance")
	RenderingServer.render_loop_enabled = false
	begin()
	_set_seed(1)
	Foes.held = true
	for l: CaveNet.Live in land.of_land().rock().net.live:
		await worked(l)
	DirAccess.remove_absolute(Settings.file)
	DirAccess.remove_absolute(SaveGame.folder)
	print("ore: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)


func worked(l: CaveNet.Live) -> void:
	var f := land.of_land()
	f.break_wall(l.id)
	var rows: Array = GameData.rows("seams").filter(func(r: Dictionary) -> bool: return r.zone == l.id)
	var here: Array = site.seams.filter(func(s: OreSeam) -> bool: return s.id.begins_with("seam_%s_" % l.id))
	ok("%s has all of the web's ore" % l.id, here.size() == rows.size(), [here.size(), rows.size()])
	for s: OreSeam in here:
		var room := l.room_at(s.position)
		var row: Dictionary = rows.filter(func(r: Dictionary) -> bool: return r.id == s.id)[0]
		var web := l.place(row.x, row.z)
		var off := Vector2(s.position.x, s.position.z).distance_to(web)
		ok("%s is in its place of the plan, or near by" % s.id, off < 7.0, off)
		var to := Vector3(room.at.x - s.position.x, 0, room.at.z - s.position.z).normalized()
		await stand(s.position + to * 2.2 + Vector3(0, 0.4, 0))
		for i in 40:
			await step()
		var under := s.position
		ok("%s stands on the floor" % s.id, f.solid_at(under - Vector3(0, 0.5, 0)) and not f.solid_at(under + Vector3(0, 1.0, 0)) and absf(under.y - room.at.y) < 1.2, [under.y, room.at.y])
		hold("wpn_iron_pick")
		hero.bag.take("mat_stone", hero.bag.count_of("mat_stone"))
		var item: String = GameData.ores[s.ore].item
		var had := hero.bag.count_of(item)
		for one: CaveFind in main.systems["caves"]._finds: # what is nearer is offered first, so the hoard beside one is opened before
			one.show_found(true)
		ok("%s is offered" % s.id, str(main._near().get("label", "")).begins_with("Mine "), main._near().get("label", ""))
		for blow in 12:
			if s.left == 0:
				break
			hero.stamina = 100.0
			Pad.send("interact", true)
			Pad.send("interact", false)
			for i in 45:
				await step()
		ok("%s is worked out and pays the web's share" % s.id, s.left == 0 and hero.bag.count_of(item) - had == int(GameData.ores[s.ore]["yield"]), [s.left, hero.bag.count_of(item) - had])
		hero.bag.take(item, hero.bag.count_of(item))
	for i in l.rooms.size():
		await basin(l, i)
	if l.id == GlowcapGrotto.CAVE:
		await grotto(l)
	for w in l.ways:
		for p in w:
			ok("the ways are free", not here.any(func(s: OreSeam) -> bool: return absf(s.position.y - p.y) < 2.5 and Vector2(s.position.x - p.x, s.position.z - p.z).length() < WIDE + 0.4), p)


## Water stands in the basins of the web's lakes and under its fall, and nowhere else, and runs out through a hole in the bed.
func basin(l: CaveNet.Live, i: int) -> void:
	var r := l.rooms[i]
	var d: CaveDress = main.systems["caves"]._dress.filter(func(one: CaveDress) -> bool: return one.cave == l and one.i == i)[0]
	await stand(r.at + Vector3(0, 0.4, 0))
	for n in 60:
		await step()
	var water := func() -> int: return d.get_children().filter(func(n: Node) -> bool: return n is MeshInstance3D and n.mesh is PlaneMesh and not n.mesh is QuadMesh and not n.is_queued_for_deletion()).size()
	var wet: bool = r.role in ["lake", "falls"]
	ok("%s room %d, %s: water %s" % [l.id, i, r.role, "stands in it" if wet else "is not there"], water.call() == int(wet), water.call())
	var held := d.get_children().filter(func(n: Node) -> bool: return n is StaticBody3D and not n.is_queued_for_deletion())
	var big: bool = r.r >= 5.2 and not wet and r.role != "mouth"
	ok("%s room %d: %s" % [l.id, i, "a pillar holds it up" if big else "it needs no pillar"], held.size() == int(big), held.size())
	if not wet:
		return
	for k in 4:
		land.of_land().dig(r.at - Vector3(0, r.pool + 0.4 * k, 0), 1.2, 9)
	d.lay(land)
	ok("and it runs out through a hole in the bed", water.call() == 0, water.call())


## The web's glowcaps, little ones and pools, each on the floor and clear of ways and ore, and it stands again after a dig.
func grotto(l: CaveNet.Live) -> void:
	var d: CaveDress = main.systems["caves"]._dress.filter(func(one: CaveDress) -> bool: return one.cave == l and one.i == GlowcapGrotto.ROOM)[0]
	await stand(d.room().at + Vector3(0, 0.4, 0))
	for n in 60:
		await step()
	var there := func() -> Array: return d.get_children().filter(func(n: Node) -> bool: return n is GlowcapGrotto and not n.is_queued_for_deletion())
	ok("the Glowcap Grotto is in Moss Hollow, once", there.call().size() == 1, there.call().size())
	var t := GlowcapGrotto.table()
	var where := GlowcapGrotto.places(l, land.of_land())
	ok("with all its caps and drips", where.size() == t.GLOWCAPS.size() + t.CAPLETS.size() + t.DRIPS.size() and where.all(func(p: Vector3) -> bool: return is_finite(p.y)), where)
	var solid: Array = there.call()[0].get_children().filter(func(n: Node) -> bool: return n is StaticBody3D)
	ok("every tall cap can be walked into", solid.size() == t.GLOWCAPS.size(), solid.size())
	for c: StaticBody3D in solid:
		var at := Vector2(c.position.x, c.position.z)
		ok("a cap leaves the way free", l.ways.all(func(w: Array) -> bool: return range(1, w.size()).all(func(k: int) -> bool:
			return Geometry2D.get_closest_point_to_segment(at, Vector2(w[k - 1].x, w[k - 1].z), Vector2(w[k].x, w[k].z)).distance_to(at) > 1.1)), at)
		ok("and the ore", site.seams.all(func(s: OreSeam) -> bool: return Vector2(s.position.x, s.position.z).distance_to(at) > WIDE + 0.4), at)
	land.of_land().dig(where[2] + Vector3(0, 0.5, 0), 1.0, 9)
	d.lay(land)
	ok("and stands again after a dig", there.call().size() == 1, there.call().size())
