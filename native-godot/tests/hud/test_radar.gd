extends Suite
## The round map at the top right: who is on it, on the side where they are, and what it keeps clear of.
##   godot --headless --fixed-fps 60 --path native-godot res://tests/one_suite.tscn -- tests/hud/test_radar.gd


## A television, not the square that a machine without a screen gives.
func start() -> Main:
	get_window().size = Vector2i(1920, 1080)
	return await super()


func on_it(r: Radar, kind: String) -> Array:
	return r.points.filter(func(p: Array) -> bool: return p[0] == kind)


func test_it_shows_who_is_about_on_the_right_side() -> void:
	var m := await start()
	m.set_process(false)
	var r: Radar = m.hud._radar
	check(r.is_visible_in_tree(), "it is there while playing")
	await frames(10)
	check(on_it(r, "person").size() > 0, "the village's people are on it")
	var foes := get_tree().get_nodes_in_group("foes")
	var f: SliceFoe = foes.filter(func(x: SliceFoe) -> bool: return x.boss_id == "")[0]
	f.set_physics_process(false)
	for x: SliceFoe in foes:
		if x != f:
			x.global_position += Vector3(0, 0, 500)
	for turn: float in [0.0, 1.2, PI, -2.0]:
		m.player.yaw.rotation.y = turn
		var right := Vector3.RIGHT.rotated(Vector3.UP, turn)
		var ahead := Vector3.FORWARD.rotated(Vector3.UP, turn)
		f.global_position = m.player.global_position + right * 20.0 + ahead * 10.0
		await frames(10)
		var got := on_it(r, "foe")
		check(got.size() == 1 and absf(got[0][1] - 20.0) < 0.6 and absf(got[0][2] - 10.0) < 0.6, "turned by %.1f a foe at the right and ahead is drawn there: %s" % [turn, got])
		var seen := m.player.camera.global_basis.inverse() * (f.global_position - m.player.global_position)
		check(seen.x > 0.0, "as it is in the picture")
	f.global_position = m.player.global_position + Vector3(47, 0, 0)
	await frames(10)
	same(on_it(r, "foe").size(), 0, "past 46 metres nobody is told")
	m.hud.mark(m.player.global_position + Vector3(300, 0, 0))
	await frames(10)
	var goal := on_it(r, "goal")
	near(Vector2(goal[0][1], goal[0][2]).length(), Radar.REACH, 0.2, "but the goal waits at the rim")
	await stop(m)


func test_it_makes_way() -> void:
	var m := await start()
	var r: Radar = m.hud._radar
	m.show_screen("pause")
	await frames(3)
	check(not r.is_visible_in_tree(), "not over a menu")
	m.show_screen("")
	await frames(3)
	check(r.is_visible_in_tree(), "back after it")
	m.hud.boss(m.boss)
	m.hud._boss.visible = true
	m.hud._process(0.0)
	check(not r.visible, "away while a boss is fought, as on the web")
	await stop(m)


func test_it_stands_clear_at_every_size() -> void:
	var m := await start()
	m.set_process(false)
	Settings.put("captions", "all")
	var heard: SoundCaptions = Hearing.find_children("*", "SoundCaptions", true, false)[0]
	for row: SoundCaptions.Row in heard._rows:
		row.label.text = "[something chitters, behind]"
		row.left = 100.0
	var r: Radar = m.hud._radar
	for text: int in [80, 100, 120, 140]:
		for edge: int in [0, 5, 10]:
			Settings.put("hud_scale", text)
			Settings.put("safe_area", edge)
			m.hud.finished("The Sunken Chapel", "Perilous · Lv 9–12", "Far beyond you. Whatever lives here will kill you.", 9.0)
			await frames(3)
			var at := r.get_global_rect()
			var what := "letters %d, edge %d" % [text, edge]
			var view := get_viewport().get_visible_rect()
			check(view.grow_individual(-view.size.x * edge / 100.0, -view.size.y * edge / 100.0, -view.size.x * edge / 100.0, 0).grow(1.5).encloses(at), what + ": inside the safe area")
			check(r.across >= 80.0, what + ": large enough to read, %d" % r.across)
			check(not at.intersects(m.hud._banner.get_global_rect()), what + ": beside what is told in the middle")
			for row: SoundCaptions.Row in heard._rows:
				check(not at.intersects(row.plate.get_global_rect()), what + ": over the words for sounds")
	for row: SoundCaptions.Row in heard._rows:
		row.left = 0.0
	Settings.put("hud_scale", 100)
	Settings.put("safe_area", 5)
	Settings.put("captions", "speech")
	await stop(m)


func test_the_hour_is_the_web_games() -> void:
	var m := await start()
	var hour: Label = m.hud._radar._hour
	await frames(20)
	check(not hour.visible, "while the world's clock stands still nothing is told")
	var was := Game.hour
	Game.hour = 17.7
	await frames(10)
	check(hour.is_visible_in_tree() and hour.text == "17:42", "and as it runs, the hour: " + hour.text)
	Game.hour = was
	await stop(m)
	same([Radar.clock(17.7), Radar.clock(0.0), Radar.clock(25.5), Radar.clock(7.3, 3)], ["17:42", "00:00", "01:30", "Day 3 – 07:18"], "in figures, with the day in a shared world")
