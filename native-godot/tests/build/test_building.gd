extends Suite
## Building a home, worked with the controller alone: LB + Y opens it, A places, X salvages, Y turns, LB and RB choose, the
## D-pad reaches further, B leaves. The buttons, prices, rules and words are the web game's (web/src/input/padPlay.ts,
## game/Game.ts updateBuild, game/systems/homestead.ts).

const PLOT := Vector2(16, -43) ## the middle of the web game's own homestead ground, in its positions


## The game with the hero on open ground, looking north, with exactly these things in the pack.
func _begin(things: Dictionary, web := PLOT) -> Main:
	get_window().size = Vector2i(1920, 1080)
	var m := await start()
	JourneyAid.empty()
	for id: String in things:
		JourneyAid.give(id, things[id])
	await _stand(m, web)
	return m


func _stand(m: Main, web: Vector2) -> void:
	var at := GameData.from_web(web.x, web.y)
	at.y = m.systems["builder"].ground(at.x, at.z) + 0.1
	m.set_down(at, m.player.yaw)
	m.player.face(Vector3.FORWARD)
	await frames(10)


func _open(m: Main) -> void:
	press(JOY_BUTTON_LEFT_SHOULDER, true)
	await frames(2)
	await tap(JOY_BUTTON_Y)
	press(JOY_BUTTON_LEFT_SHOULDER, false)
	await frames(3)


## RB until this piece is the one in hand.
func _choose(m: Main, kind: String) -> void:
	for i in 40:
		if m.systems["builder"].kind == kind:
			return
		await tap(JOY_BUTTON_RIGHT_SHOULDER, 2)
	check(false, "%s can be chosen" % kind)


func _kinds(m: Main) -> Array:
	return m.home.plot.pieces.map(func(p: Dictionary) -> String: return p.kind)


func _status(m: Main) -> String:
	return m.systems["builder"].status


func _shown(m: Main) -> String:
	var out: Array[String] = []
	for l: Label in m.systems["builder"].panel.find_children("*", "Label", true, false):
		if l.is_visible_in_tree():
			out.append(l.text)
	return " / ".join(out)


func test_place_turn_choose_salvage_and_leave() -> void:
	var m := await _begin({"mat_wood": 20})
	var b: Node = m.systems["builder"]
	check(not b.on and not b.panel.visible, "nobody is building yet")
	await _open(m)
	check(b.on and b.panel.visible and m.hud.screen == "" and m.player.controls, "LB + Y begins, and the hero can still walk and look")
	same([b.kind, _status(m)], ["floor", ""], "with a floor that may go here")
	check(_shown(m).contains("Floor") and _shown(m).contains("Wood 20 / 2") and _shown(m).contains("0 / 240"), "the piece, its price and how many stand: " + _shown(m))
	check(_shown(m).contains("more pieces to discover"), "and that there is more to find")
	await tap(JOY_BUTTON_A)
	same([_kinds(m), m.player.bag.count_of("mat_wood")], [["floor"], 18], "A places it, and it is paid for")
	same(m.hud._line.text, "Floor placed.", "and said")
	same(_status(m), "That snap point is occupied.", "a second does not go on the first")
	await tap(JOY_BUTTON_A)
	same([m.home.plot.pieces.size(), m.player.bag.count_of("mat_wood")], [1, 18], "and A does nothing then")
	await tap(JOY_BUTTON_RIGHT_SHOULDER)
	same(b.kind, "wall", "RB is the next piece")
	await tap(JOY_BUTTON_LEFT_SHOULDER)
	same(b.kind, "floor", "LB the one before")
	await tap(JOY_BUTTON_DPAD_RIGHT)
	same(b.kind, "wall", "and so are the arrows")
	var turn: int = b.turn
	await tap(JOY_BUTTON_Y)
	same(b.turn, (turn + 1) % 4, "Y turns it a quarter")
	await tap(JOY_BUTTON_Y)
	axis(JOY_AXIS_TRIGGER_RIGHT, 1.0)
	await frames(4)
	axis(JOY_AXIS_TRIGGER_RIGHT, 0.0)
	await frames(4)
	same([_kinds(m), m.player.bag.count_of("mat_wood")], [["floor", "wall"], 14], "RT places as well")
	near(m.player.swing_left(), 0.0, 0.0, "and is no blow")
	await tap(JOY_BUTTON_X)
	b.point_at(m.home.plot.pieces[1])
	check(b.removing and _shown(m).contains("Salvage") and _shown(m).contains("+2"), "X turns to salvage, and says what comes back: " + _shown(m))
	await tap(JOY_BUTTON_A)
	same([m.home.plot.pieces.size(), m.player.bag.count_of("mat_wood")], [1, 16], "half of the wall's wood comes back")
	same(m.hud._line.text, "Piece salvaged. Half of each cost returned, rounded down.", "in the web game's words")
	var at: Vector3 = m.player.global_position
	await tap(JOY_BUTTON_B)
	await frames(20)
	check(not b.on and not b.panel.visible and at.distance_to(m.player.global_position) < 0.2, "B leaves, and is no dodge")
	await stop(m)


func test_what_stops_a_piece_is_said() -> void:
	var m := await _begin({"mat_wood": 9})
	var b: Node = m.systems["builder"]
	await _open(m)
	await _choose(m, "roof")
	same(_status(m), "A roof needs a wall or doorway along one edge.", "a roof on nothing")
	await _choose(m, "wall")
	same(_status(m), "", "a wall may stand")
	await tap(JOY_BUTTON_A)
	await _choose(m, "roof")
	same(_status(m), "", "and carries the roof")
	await tap(JOY_BUTTON_A)
	same(_kinds(m), ["wall", "roof"], "both stand")
	await tap(JOY_BUTTON_X)
	b.point_at(m.home.plot.pieces[0])
	same(_status(m), "Remove the supported roof first.", "the wall under it stays")
	b.point_at({})
	await tap(JOY_BUTTON_X)
	await _choose(m, "wall")
	for i in 3:
		await tap(JOY_BUTTON_DPAD_UP)
	same(_status(m), "Not enough materials.", "one wood does not make a wall")
	check(_shown(m).contains("3 more Wood"), "the panel says how much is short: " + _shown(m))
	var far: float = b.reach
	await tap(JOY_BUTTON_DPAD_DOWN)
	near(b.reach, far - 0.75, 0.001, "D-pad down brings it nearer")
	JourneyAid.give("mat_wood", 10)
	# the hero's own feet, a road, the place everybody starts from, and a house
	for i in 8:
		await tap(JOY_BUTTON_DPAD_DOWN)
	near(b.reach, 1.5, 0.001, "no nearer than a step")
	for place: Array in [[Vector2(1.5, -24.5), "This place is protected."], [Vector2(-12, -18.2), "Something is in the way."]]:
		await _choose(m, "floor")
		await _stand(m, place[0])
		b.reach = 3.0
		await frames(6)
		same(_status(m), place[1], "at %s" % place[0])
	await stop(m)


func test_it_is_there_after_loading() -> void:
	var m := await _begin({"mat_wood": 20, "mat_iron": 1, "mat_stone": 4})
	await _open(m)
	await tap(JOY_BUTTON_A)
	await _choose(m, "chest")
	await tap(JOY_BUTTON_A)
	same(_kinds(m), ["floor", "chest"], "a chest stands on the floor")
	await tap(JOY_BUTTON_B)
	await _up_to(m)
	same(m.home.move(m.home.key(m.home.plot.pieces[1]), "mat_stone", true, m.player.bag), "", "and holds a stone")
	Main.saving = true
	Game.keeps = true
	same(m.save(), OK, "kept")
	var was := m.home.to_data()
	await stop(m)
	var n := await start()
	Main.saving = false
	same(n.home.to_data(), was, "every piece, what is in the chest and the book")
	check(n.systems["builder"].view.count() == 2, "and they are drawn")
	JourneyAid.home(null)
	same(n.home.plot.pieces.size(), 0, "a journey saved before there was building loads as well")
	await stop(n)


func test_crafting_at_a_bench_of_ones_own() -> void:
	var m := await _begin({"mat_wood": 18, "mat_copper": 2, "mat_flint": 5, "mat_fibre": 5})
	var b: Node = m.systems["builder"]
	check(b.workplace().recipes.all(func(r: Dictionary) -> bool: return r.station == "hand"), "away from any bench only what is made by hand")
	await _open(m)
	await _choose(m, "bench")
	await tap(JOY_BUTTON_A)
	same(_kinds(m), ["bench"], "the bench stands")
	await tap(JOY_BUTTON_B)
	press(JOY_BUTTON_DPAD_UP, false)
	await _up_to(m)
	same(m.hud._prompt.text, "Craft at your bench", "X is offered there")
	await tap(JOY_BUTTON_X)
	same(m.hud.screen, "craft", "and opens crafting")
	check(m.hud._title.text.contains("Workbench"), "at the bench: " + m.hud._title.text)
	await _light(m, "Stone Hatchet")
	await tap(JOY_BUTTON_A)
	same([m.player.bag.count_of("wpn_stone_hatchet"), m.player.bag.count_of("mat_flint")], [1, 3], "a Stone Hatchet is made")
	await _light(m, "Oak Buckler")
	await tap(JOY_BUTTON_A)
	same(m.player.bag.equipped("off").get("id", ""), "arm_home_buckler", "and what only a home bench makes, straight onto the arm")
	await tap(JOY_BUTTON_B)
	same(m.hud.screen, "", "B leaves")
	await _stand(m, PLOT - Vector2(0, 8))
	same(b.make(GameData.rows("recipes").filter(func(r: Dictionary) -> bool: return r.out == "wpn_stone_hatchet")[0]), "Stand at the bench or the forge for that.", "not from afar")
	await stop(m)


## Walks on until X is offered something, as whoever holds the stick would.
func _up_to(m: Main) -> void:
	axis(JOY_AXIS_LEFT_Y, -1.0)
	for i in 120:
		await frames(1)
		if not m.systems["builder"].near(Vector3.ZERO).is_empty():
			break
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(12)


func _walk(m: Main, seconds: float) -> void:
	axis(JOY_AXIS_LEFT_Y, -1.0)
	await frames(int(seconds * 60))
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(12)


func _light(m: Main, name_: String) -> void:
	for i in 30:
		var f := get_viewport().gui_get_focus_owner() as Button
		if f and f.text.begins_with(name_):
			return
		await tap(JOY_BUTTON_DPAD_DOWN, 2)
	check(false, name_ + " is on the page")


func test_the_villages_bench_and_forge() -> void:
	var m := await _begin({"mat_flint": 2, "mat_wood": 2, "mat_fibre": 1, "mat_copper": 4, "wpn_stone_pick": 1}, Vector2(6.6, 12.6))
	await tap(JOY_BUTTON_DPAD_DOWN)
	check(m.hud._title.text.contains("Workbench"), "at Hearthfen's bench: " + m.hud._title.text)
	await _light(m, "Stone Hatchet")
	await tap(JOY_BUTTON_A)
	same(m.player.bag.count_of("wpn_stone_hatchet"), 1, "it is made there")
	await tap(JOY_BUTTON_B)
	JourneyAid.give("mat_wood", 2)
	await _stand(m, Vector2(10, 4.4))
	await tap(JOY_BUTTON_DPAD_DOWN)
	check(m.hud._title.text.contains("Mara's Forge"), "at the forge: " + m.hud._title.text)
	await _light(m, "Copper Pick")
	await tap(JOY_BUTTON_A)
	same(m.player.bag.count_of("wpn_copper_pick"), 0, "a Copper Pick wants level 2")
	await tap(JOY_BUTTON_B)
	JourneyAid.learn(int(GameData.level_xp[1]))
	await tap(JOY_BUTTON_DPAD_DOWN)
	await _light(m, "Copper Pick")
	await tap(JOY_BUTTON_A)
	same([m.player.bag.count_of("wpn_copper_pick"), m.player.bag.count_of("mat_copper")], [1, 0], "and is made then")
	await stop(m)


func test_a_bed_to_wake_in_and_a_fire() -> void:
	var m := await _begin({"mat_wood": 10, "mat_fibre": 2, "mat_stone": 4})
	await _open(m)
	await _choose(m, "bed")
	same(_status(m), "", "a bedroll may go here")
	await tap(JOY_BUTTON_A)
	await tap(JOY_BUTTON_B)
	await _up_to(m)
	same(m.hud._prompt.text, "Set home respawn at this bedroll", "X is offered at the bed")
	await tap(JOY_BUTTON_X)
	same(m.hud._line.text, "Home respawn set.", "and is said")
	var bed := GameData.from_web(m.home.plot.pieces[0].x, m.home.plot.pieces[0].z)
	m.set_down(Vector3(20, 0.2, 30), m.player.yaw)
	m.player.take_hit(9999, Vector3.ZERO)
	await frames(120)
	await frames(60)
	check(m.player.hp > 0.0 and m.player.global_position.distance_to(bed) < 1.5, "whoever falls wakes there")
	same(m.hud._line.text, "You wake at your homestead.", "and is told where")
	await _stand(m, PLOT + Vector2(6, 0))
	await _open(m)
	await _choose(m, "campfire")
	await tap(JOY_BUTTON_A)
	await tap(JOY_BUTTON_B)
	await _up_to(m)
	m.player.hp = 50.0
	await tap(JOY_BUTTON_X)
	near(m.player.hp, 74.0, 0.01, "the fire gives 24 back")
	await stop(m)


func test_a_chest_by_controller() -> void:
	var m := await _begin({"mat_wood": 8, "mat_iron": 1})
	await _open(m)
	await _choose(m, "chest")
	same(_status(m), "", "a chest may go here")
	await tap(JOY_BUTTON_A)
	await tap(JOY_BUTTON_B)
	await _up_to(m)
	same(m.hud._prompt.text, "Open storage chest", "X is offered at the chest")
	await tap(JOY_BUTTON_X)
	same([m.hud.screen, m.hud._title.text], ["chest", "Storage chest   0 / 16"], "it opens")
	await tap(JOY_BUTTON_A)
	await tap(JOY_BUTTON_A)
	same([m.home.stored("mat_wood"), m.player.bag.count_of("mat_wood")], [2, 2], "A puts in one at a time")
	await tap(JOY_BUTTON_DPAD_LEFT)
	await tap(JOY_BUTTON_A)
	same([m.home.stored("mat_wood"), m.player.bag.count_of("mat_wood")], [1, 3], "and takes one out on the other side")
	await tap(JOY_BUTTON_B)
	same(m.hud.screen, "", "B closes it")
	await _open(m)
	await tap(JOY_BUTTON_X)
	m.systems["builder"].point_at(m.home.plot.pieces[0])
	same(_status(m), "Empty the chest before removing it.", "a full one is not taken down")
	await stop(m)


func test_a_station_is_made_better() -> void:
	var m := await _begin({"mat_wood": 12, "mat_copper": 1, "mat_iron": 2})
	await _open(m)
	await _choose(m, "bench")
	await tap(JOY_BUTTON_A)
	await tap(JOY_BUTTON_B)
	await _up_to(m)
	await tap(JOY_BUTTON_X)
	await _light(m, "Improve Home Workbench")
	await tap(JOY_BUTTON_A)
	same([m.home.tier_near("bench", _web(m)), m.player.bag.count_of("mat_iron")], [2, 0], "the bench is of the second tier, and paid for")
	await stop(m)


func _web(m: Main) -> Vector2:
	return Vector2(-m.player.global_position.x, -m.player.global_position.z)


## What stands is solid: a wall stops the hero, stairs carry them up, and the roof holds them.
func test_what_stands_is_solid() -> void:
	var m := await _begin({})
	var h: RefCounted = m.home
	h.plot.pieces = [h.snap("stairs", PLOT.x + 1, PLOT.y + 3, 0), h.snap("wall", PLOT.x + 1, PLOT.y + 5, 0), h.snap("wall", PLOT.x + 1, PLOT.y + 7, 0), h.snap("roof", PLOT.x + 1, PLOT.y + 5.5, 0), h.snap("fence", PLOT.x + 7, PLOT.y + 3, 0)]
	h.changed.emit()
	await _stand(m, Vector2(h.plot.pieces[0].x, PLOT.y - 0.5))
	var top := 0.0
	axis(JOY_AXIS_LEFT_Y, -1.0)
	for i in 90:
		await frames(1)
		top = maxf(top, m.player.global_position.y)
		if _web(m).y > float(h.plot.pieces[3].z):
			break
	axis(JOY_AXIS_LEFT_Y, 0.0)
	await frames(30)
	near(m.player.global_position.y, 2.5, 0.12, "up the stairs and onto the roof (highest %.2f, at %s)" % [top, _web(m)])
	await _stand(m, Vector2(h.plot.pieces[4].x, PLOT.y - 0.5))
	await _walk(m, 1.5)
	check(_web(m).y < float(h.plot.pieces[4].z), "a fence is not jumped, as in the web game: %s" % _web(m))
	await stop(m)


## The land can be dug: not from under a house, and no house goes on the edge of a pit.
func test_ground_that_was_dug() -> void:
	var m := await _begin({"mat_wood": 9}, Vector2(120, 60))
	var h: Home = m.home
	h.plot.pieces = [h.snap("floor", 120, 68, 0)]
	h.changed.emit()
	var site := m.world.site
	var under := GameData.from_web(120, 68)
	under.y = m.systems["builder"].ground(under.x, under.z) - 0.2
	var kept := site.dig_at(under, 1.0, 5)
	same([kept.changed, kept.why], [false, LandHolds.PLOT], "nobody digs under a floor")
	var pit := GameData.from_web(120, 58)
	var was: float = m.systems["builder"].ground(pit.x, pit.z)
	for deep in 4:
		var r := site.dig_at(Vector3(pit.x, was - 0.3 - deep * 0.7, pit.z), 1.3, 5)
		check(r.changed, "but elsewhere it gives: %s" % r.get("why", ""))
	check(m.systems["builder"].ground(pit.x, pit.z) < was - 1.0, "building knows the pit: %.1f, was %.1f" % [m.systems["builder"].ground(pit.x, pit.z), was])
	await _stand(m, Vector2(120, 55))
	await _open(m)
	same(_status(m), "Ground is too uneven here.", "and puts no floor on it")
	await stop(m)


func test_with_friends_nobody_builds() -> void:
	var m := await _begin({"mat_wood": 9})
	JourneyAid.home({"pieces": [m.home.snap("floor", PLOT.x + 4, PLOT.y, 0)]})
	Net.roster[7] = "a friend"
	Net.roster[1] = "us"
	await frames(6)
	await _open(m)
	check(not m.systems["builder"].on, "the web game keeps homesteads to a world of one's own")
	same(m.hud._line.text, "Homesteads are personal to Single Player and do not sync to online realms.", "and says so")
	same(m.systems["builder"].view.count(), 0, "nor are ours seen meanwhile")
	Net.roster.clear()
	await frames(6)
	same(m.systems["builder"].view.count(), 1, "and are back when they have gone")
	await stop(m)


## Wild ground, a camp, a village (systems/settlement.ts): the panel says what the next one wants, and a rise is told.
func test_a_camp_and_then_a_village() -> void:
	var m := await _begin({"mat_wood": 9, "mat_stone": 9, "mat_fibre": 9})
	var b: Node = m.systems["builder"]
	await _open(m)
	check(_shown(m).contains("Wild ground") and _shown(m).contains("Next: Camp") and _shown(m).contains("Bedroll 0/1"), "nothing stands yet: " + _shown(m))
	await _choose(m, "bed")
	await tap(JOY_BUTTON_A)
	same(m.hud._line.text, "Bedroll placed.", "a bed alone is no camp")
	await _stand(m, PLOT + Vector2(6, 0))
	await _choose(m, "campfire")
	await tap(JOY_BUTTON_A)
	same(m.hud._line.text, "A bedroll and a fire. This is a camp now.", "with a fire it is")
	check(_shown(m).contains("Next: Village") and _shown(m).contains("Beds 1/4") and _shown(m).contains("Food in store 0/10"), "and what a village wants: " + _shown(m))
	for part: Array in [[100, 80], [140, 100]]:
		Settings.put("hud_scale", part[0])
		Settings.put("safe_area", part[1])
		await frames(4)
		for kind: String in ["base_alchemy", "roof", "base_forge"]:
			b.kind = kind
			await frames(3)
			var at: Rect2 = b.panel.get_global_rect()
			check(get_viewport().get_visible_rect().encloses(at), "%s fits at %d%%: %s in %s" % [kind, part[0], at, get_viewport().get_visible_rect().size])
	Settings.put("hud_scale", 100)
	await frames(4)
	var h: Home = m.home
	for i in 4:
		h.plot.pieces.append(h.snap("palisade", 10 + i * 2, -34, 0))
		h.plot.pieces.append(h.snap("bed", 10 + i * 2, -50, 0))
	h.plot.pieces.append_array([h.snap("well", 20, -46, 0), h.snap("bench", 24, -46, 0), h.snap("chest", 24, -42, 0)])
	same(h.ledger().tier, 0, "food is still missing")
	h.plot.chests[h.key(h.plot.pieces[-1])] = [{"id": "cons_bread", "n": 10}]
	same([h.ledger().tier, h.ledger().name, h.ledger().needs], [1, "Village", []], "ten portions make the village")
	await stop(m)


## The shapes, places and ground rules against the web game's own tables.
func test_the_same_pieces_as_the_web_game() -> void:
	var web: Dictionary = GameData.table("homestead_pieces")
	var shapes: Dictionary = GameData.table("homestead_shapes")
	same(Home.kinds(), web.keys(), "every piece, in the web game's order")
	for kind: String in web:
		check(shapes.has(kind) and shapes[kind].at.size() % 9 == 0, kind + " has its shape")
		var box := HomeView.mesh_of(kind).get_aabb()
		check(box.size.length() > 0.5 and box.size.length() < 5.0, "%s is %s" % [kind, box.size])
	near(HomeView.deck([0.0, 0.0, 0.0, 0.0, 0.0]).top, float(GameData.table("homestead").homestead.WOOD_DECK_TOP), 0.0001, "a floor on level ground")
	var up := HomeView.deck([0.0, 0.4, 0.0, 0.0, 0.1])
	near(up.top, 0.56, 0.0001, "on a slope it is as high as the highest corner")


## A save with a broken home opens all the same: only what is broken is lost, and the hero keeps the rest.
func test_a_spoiled_home_costs_only_itself() -> void:
	var m := await start()
	JourneyAid.give("mat_copper", 3)
	Game.keeps = true
	same(m.save(), OK, "kept")
	var file := Game.path(0)
	var good: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(file))
	var floor_ := m.home.snap("floor", 16.0, -39.0, 0)
	for bad: Variant in [null, 7, "x", [], {"p": "x"}, {"pieces": [null, 3, {}, {"kind": "no"}, {"kind": "floor", "x": "a", "z": null}]}, {"pieces": 5}, {"chests": [1], "bed": 9}]:
		JourneyAid.home({"pieces": [floor_]})
		same(m.home.plot.pieces.size(), 1, "a home stands")
		var d := good.duplicate(true)
		d["homesteads"] = {Game.hero: bad}
		JourneyAid.empty()
		_open_as(file, d)
		await frames(2)
		check(m.home.plot.pieces.is_empty(), "nothing of the last home stays: %s" % [bad])
		check(m.player.bag.count_of("mat_copper") == 3, "the hero has what they had: %s" % [bad])
		same(m.save(), OK, "and it can be kept again: %s" % [bad])
	# the book of recipes is a page of the diary, and as easily spoiled
	for bad: Variant in [[3, null, {}], "x", 9]:
		var d := good.duplicate(true)
		d["codexes"][Game.hero]["rc"] = bad
		_open_as(file, d)
		await frames(2)
		check(m.home.book.all(func(k: Variant) -> bool: return k is String), "a spoiled book: %s" % [bad])
	# package 3 kept its homes in the old file, where nothing had been checked yet
	var old := {"pieces": [floor_, null, {"kind": "no"}], "bed": 9, "chests": [1], "rc": ["piece:floor", 4]}
	same(Game.realm.read_plot(Home._whole(old)).pieces.size(), 1, "of an old one, what is whole comes along")
	await stop(m)


func _open_as(file: String, d: Dictionary) -> void:
	DirAccess.remove_absolute(file + ".bak")
	var f := FileAccess.open(file, FileAccess.WRITE)
	f.store_string(JSON.stringify(d))
	f.close()
	same(Game.open(0), "", "opens")
