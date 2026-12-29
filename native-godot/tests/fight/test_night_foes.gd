extends Suite
## The night director (ticket 42): after dusk the night slots of Hearthfen's land wake where the web
## game puts them, and dawn takes the idle ones back. The bear stands at any hour.


func _plan(hour: float, at: Vector2, active := {}, died := {}, rolled := 0.99, now := 1000.0) -> Dictionary:
	return NightDirector.plan(GameData.rows("night_spawns"), hour, "over", at, now, active, died,
		func(_group: String) -> float: return rolled)


func _keys(plan: Dictionary) -> Array:
	return plan.wake.map(func(s: Dictionary) -> String: return s.key)


func test_night_is_the_web_games_night() -> void:
	check(not NightDirector.is_night(20.4), "dusk has not fallen at 20:24")
	check(NightDirector.is_night(20.5), "night from 20:30")
	check(NightDirector.is_night(5.4), "still night in the small hours")
	check(not NightDirector.is_night(5.5), "dawn at 05:30")
	same(NightDirector.night_of(3, 23.0), 3, "the evening belongs to its day")
	same(NightDirector.night_of(3, 2.0), 2, "the small hours belong to the evening before")
	near(NightDirector.roll(1, "ov_wraith"), 0.7711, 0.0001, "the roll is the web game's FNV-1a")
	same(NightDirector.roll(4, "ov_wraith"), NightDirector.roll(4, "ov_wraith"), "the same all night")


func test_the_director_wakes_only_what_the_web_game_wakes() -> void:
	# 40 m south of the warg's glade (web 28, 72), in the hero's own land
	same(_keys(_plan(12.0, Vector2(28, 32))), [], "by day the night slots sleep")
	same(_keys(_plan(23.0, Vector2(28, 32))), ["nt_ov_warg_1"], "at night the warg wakes")
	check("nt_ov_warg_1" not in _keys(_plan(23.0, Vector2(28, 66))), "nothing wakes beside the hero")
	same(_keys(_plan(23.0, Vector2(28, -40))), [], "nor somewhere the hero will not go")
	# the bear's slot is "always": it stands at any hour, near enough and no nearer
	same(_keys(_plan(12.0, Vector2(150, 110))), ["nt_ov_bear_1"], "the bear stands by day")
	# the wraith is a chance elite: tonight's roll decides, once for the group
	same(_keys(_plan(23.0, Vector2(100, 20), {}, {}, 0.1)), ["nt_ov_wraith_1"], "a low roll wakes the wraith")
	same(_keys(_plan(23.0, Vector2(100, 20), {}, {}, 0.9)), [], "a high roll leaves it sleeping")
	# a killed slot rests 180 s before it may wake again
	same(_keys(_plan(23.0, Vector2(28, 32), {}, {"nt_ov_warg_1": 900.0})), [], "a fresh kill rests")
	same(_keys(_plan(23.0, Vector2(28, 32), {}, {"nt_ov_warg_1": 800.0})), ["nt_ov_warg_1"],
		"and wakes when the rest is over")


func test_dawn_takes_the_idle_and_never_the_fighting() -> void:
	var idle := _plan(7.0, Vector2(28, 32), {"nt_ov_warg_1": false})
	same(idle.rest, ["nt_ov_warg_1"], "at dawn the idle warg is put to rest")
	var fighting := _plan(7.0, Vector2(28, 32), {"nt_ov_warg_1": true})
	same(fighting.rest, [], "a foe that is fighting is never pulled away")
	var left := _plan(23.0, Vector2(28, -60), {"nt_ov_warg_1": false})
	same(left.rest, ["nt_ov_warg_1"], "left far behind, it rests too")
	var bear := _plan(7.0, Vector2(150, 110), {"nt_ov_bear_1": false})
	same(bear.rest, [], "the bear is not taken at dawn")


func test_the_warg_stands_in_the_glade_after_dusk() -> void:
	var m := await start()
	m.hour = 23.0
	m.player.global_position = Vector3(-28, 0, -32) # 40 m from the warg's place, in Godot's turning of the map
	m._night_t = 0.0
	m._tend_night(0.1)
	await frames(3)
	check(m._night_foes.has("nt_ov_warg_1"), "the warg stands")
	var warg: SliceFoe = m._night_foes["nt_ov_warg_1"]
	same(warg.kind, "warg", "a warg, as the slot says")
	same(warg.called(), "Warg", "and it has its name")
	check(warg.global_position.distance_to(Vector3(-28, warg.global_position.y, -72)) < 2.0,
		"where the web game puts it: %s" % warg.global_position)
	check(warg.hp == 140.0, "with the web game's health")
	# asked again, it is not woken twice
	m._night_t = 0.0
	m._tend_night(0.1)
	same(m._night_foes.size(), 1, "one warg, however often the director is asked")
	# dawn takes it back, unpaid
	var xp: int = m.player.progress.xp
	m.hour = 7.0
	m._night_t = 0.0
	m._tend_night(0.1)
	await frames(3)
	check(m._night_foes.is_empty(), "at dawn the glade is empty again")
	same(m.player.progress.xp, xp, "and nobody was paid for it")
	await stop(m)


func test_a_killed_night_foe_pays_and_rests() -> void:
	var m := await start()
	m.hour = 23.0
	m.player.global_position = Vector3(-28, 0, -32)
	m._night_t = 0.0
	m._tend_night(0.1)
	await frames(3)
	var warg: SliceFoe = m._night_foes["nt_ov_warg_1"]
	var xp: int = m.player.progress.xp
	warg.take_hit(9999, m.player.global_position)
	await frames(3)
	same(m.player.progress.xp, xp + 48, "the warg pays its web xp")
	check(not m._night_foes.has("nt_ov_warg_1"), "the slot stands empty")
	m._night_t = 0.0
	m._tend_night(0.1)
	check(m._night_foes.is_empty(), "and rests before it wakes again, the same night")
	await stop(m)


func test_no_night_foes_behind_the_title_or_in_the_deep() -> void:
	var m := await start()
	m.hour = 23.0
	m.player.global_position = Vector3(-28, 0, -32)
	m.show_screen("title")
	m._night_t = 0.0
	m._tend_night(0.1)
	check(m._night_foes.is_empty(), "nothing wakes behind the title")
	m.show_screen("")
	m.player.global_position = Vector3(-28, 200, -32) # down the shaft
	m._night_t = 0.0
	m._tend_night(0.1)
	check(m._night_foes.is_empty(), "nor while the hero is in the deep")
	await stop(m)
