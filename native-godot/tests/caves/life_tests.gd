extends "res://tests/caves/join_tests.gd"
## Who lives in the caves, in the running game: the web's own spiders and bats in their places. On a land whose open caves
## have none (Moss Hollow is peaceful) only that is asked, and that one put there by hand keeps to the open.

var life: CaveLife


func _ready() -> void:
	Main.saving = false
	SaveGame.folder = "user://test_life_%d" % OS.get_process_id()
	await get_tree().process_frame
	Settings.file = SaveGame.folder.path_join("settings.json") # never the player's own
	DirAccess.make_dir_recursive_absolute(SaveGame.folder)
	Settings.put("preset", "performance")
	RenderingServer.render_loop_enabled = false
	begin()
	_set_seed(1)
	life = main.systems["caves"].find_children("*", "CaveLife", true, false)[0]
	for i in 40:
		await step()
	await places()
	await roams()
	var full := false
	for l: CaveNet.Live in land.of_land().rock().net.live:
		if not l.spawns.is_empty():
			full = true
			await hunted(l)
	if full:
		await again()
	DirAccess.remove_absolute(Settings.file)
	DirAccess.remove_absolute(SaveGame.folder)
	print("life: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")
	get_tree().quit(0 if _failed == 0 else 1)


func of(l: CaveNet.Live) -> Array[Foe]:
	return Foes.all.filter(func(f: Foe) -> bool: return l.spawns.any(func(s: Dictionary) -> bool: return s.key == f.key))


func places() -> void:
	for l: CaveNet.Live in land.of_land().rock().net.live:
		var plan: Array = GameData.table("cave_layouts")[l.id].spawns
		var here := of(l)
		print("%s: %s" % [l.id, here.map(func(f: Foe) -> String: return f.kind)])
		ok("%s: the web's own live here, once each" % l.id, here.size() == plan.size(), here.size())
		for s: Dictionary in plan:
			var f := Foes.by_key(s.key)
			ok("%s is a %s" % [s.key, s.kind], f != null and f.kind == s.kind)
			if f == null:
				continue
			var at := f.global_position
			ok("%s stands on the floor of its cave" % s.key, site.is_below(at) and not land.of_land().solid_at(at + Vector3.UP * 0.6) and absf(land.of_land().floor_at(at + Vector3.UP * 0.6) - at.y) < 0.5, [at, land.of_land().floor_at(at + Vector3.UP * 0.6)])
			ok("%s has the web's body" % s.key, f.body != null and f.body.has_method("follow"), f.body)


## Pushed about for half a minute, it never leaves the open nor falls out of the cave.
func roams() -> void:
	var l: CaveNet.Live = land.of_land().rock().net.live[-1]
	var dice := RandomNumberGenerator.new()
	dice.seed = 7
	var r := l.rooms[-1]
	await stand(r.at + Vector3(0, 0.4, 0))
	var at := r.at
	var went := 0.0
	var bad := 0
	var way := Vector2.RIGHT
	var took := Time.get_ticks_usec()
	for i in 1800:
		if i % 40 == 0:
			way = Vector2.from_angle(dice.randf() * TAU) * 5.4 / 60.0
		var to := life.step(at, way, 0.6)
		went += to.distance_to(at)
		at = to
		bad += int(land.of_land().solid_at(at + Vector3.UP * 0.65) or at.y < r.at.y - 6.0)
	took = Time.get_ticks_usec() - took
	print("one step of one creature: %.3f ms" % (took / 1800.0 / 1000.0))
	ok("one that lives below keeps to the open", bad == 0 and went > 20.0, [bad, went, at])


func hunted(l: CaveNet.Live) -> void:
	for f in of(l):
		if f.kind in ["cave_spider", "cave_bat"]:
			await _hunt(l, f)
			break
	for f in of(l):
		if f.kind == "cave_bat" and of(l)[0].kind != "cave_bat":
			await _hunt(l, f)
			break


func _hunt(l: CaveNet.Live, f: Foe) -> void:
	var hurt: Variant = hero # whichever hero this land has
	var most: float = hurt.max_hp
	var what := "%s %s" % [l.id, f.key]
	Foes.held = true
	hurt.hp = most
	# over its head, on the grass
	await stand(on_grass(f.global_position.x, f.global_position.z))
	Foes.held = false
	for i in 120:
		await step()
	ok("%s: nobody on the grass wakes it" % what, f.state in [Foe.IDLE, Foe.RETURN], f.state)
	ok("%s: nor sees it" % what, f.body.get_children().all(func(n: Node) -> bool: return not n is Node3D or not n.visible))
	Foes.held = true
	f.stand(f.home)
	var room := l.room_at(f.global_position)
	var to := (room.at - f.global_position) * Vector3(1, 0, 1)
	var by := f.global_position + (to.normalized() if to.length() > 1.0 else Vector3.RIGHT) * 5.0
	by.y = land.of_land().floor_at(Vector3(by.x, room.at.y + 1.2, by.z)) + 0.2
	await stand(by)
	ok("%s: down here it is seen" % what, f.body.get_children().any(func(n: Node) -> bool: return n is Node3D and n.visible))
	Foes.held = false
	var seen: Dictionary = {}
	var bad := 0
	var least := most
	for i in 1200:
		await step()
		seen[f.state] = true
		bad += int(land.of_land().solid_at(f.global_position + Vector3.UP * 0.65))
		least = minf(least, hurt.hp)
		if least < most and i > 200:
			break
	ok("%s: in full sight" % what, f.body.is_visible_in_tree())
	ok("%s: and nothing of the land above shows from below" % what, get_tree().root.find_children("*", "LandMarks", true, false).all(func(n: Node3D) -> bool: return not n.visible))
	ok("%s: it comes, shows its blow and strikes" % what, seen.has(Foe.CHASE) and seen.has(Foe.TELL) and seen.has(Foe.ACTIVE), seen.keys())
	ok("%s: and it hurts" % what, least < most and least > 0.0, least)
	ok("%s: never through the rock" % what, bad == 0, bad)
	Foes.held = true
	hurt.hp = most
	var xp: int = hero.progress.xp
	var had: Dictionary = hero.progress.kills.duplicate()
	hold("wpn_iron_sword")
	for i in 40:
		if not f.alive:
			break
		var side := (hero.global_position - f.global_position) * Vector3(1, 0, 1)
		f.global_position = life.step(hero.global_position - side.normalized() * 1.4, Vector2.ZERO, f.radius)
		look_along(f.global_position - hero.global_position)
		await swing()
	ok("%s: RT fells it" % what, not f.alive, f.hp)
	var due := 0 # a wide swing may fell its neighbours as well
	for kind: String in hero.progress.kills:
		due += (int(hero.progress.kills[kind]) - int(had.get(kind, 0))) * int(GameData.table("foes")[kind].xp)
	ok("%s: for the web's experience, once each" % what, hero.progress.xp == xp + due and int(hero.progress.kills.get(f.kind, 0)) > int(had.get(f.kind, 0)), [xp, hero.progress.xp, due])
	Foes.held = false


## One that fell stands again behind the hero's back, on its own floor; and another rock has its own.
func again() -> void:
	var f: Foe = Foes.all.filter(func(o: Foe) -> bool: return o.den != null and not o.alive)[-1] # where the hero still is
	f._again = 0.0
	for i in 30:
		await step()
	ok("none stands up before our eyes", not f.alive)
	await stand(on_grass(-130.0, 20.4))
	for i in 60:
		await step()
	ok("but behind our back it does", f.alive and f.hp == f.max_hp)
	ok("down in its cave", site.is_below(f.global_position) and absf(f.global_position.y - life.floor_of(f)) < 0.6, f.global_position)
	var many := Foes.all.size()
	_set_seed(2)
	for i in 60:
		await step()
	ok("another world has as many, and none twice", Foes.all.size() == many, [many, Foes.all.size()])
	await places()
