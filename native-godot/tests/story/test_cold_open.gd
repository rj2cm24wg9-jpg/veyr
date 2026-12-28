extends Suite
## The cold open: a brand-new hero meets the deathless knight on the Kingsroad and wakes in Hearthfen
## marked, however it ends. Never on Continue, never twice, and nothing is counted against you.


func test_the_knight_stands_on_the_kingsroad() -> void:
	var m := await start()
	m.start_cold_open()
	await frames(3)
	check(m._cold != null, "the knight stands")
	same(m._cold.kind, "undead_knight", "a dead knight")
	check(m._cold.hp > 100000.0, "deathless: no new hero brings him down")
	check(m.player.global_position.distance_to(m._cold.global_position) > 5.0, "down the road from the hero")
	check(m.player.global_position.x > 90.0, "out at the gate, not in the village")
	same(m._next().title, "The Kingsroad, at night", "no Hearthfen errand on screen")
	m.end_cold_open()
	await frames(2)
	check(m._cold == null, "the knight is gone on waking")
	check(m.player.global_position.distance_to(Vector3(-7.4, 0.1, -11.3)) < 1.0, "wakes by the bed in Hearthfen")
	same(m.player.hp, float(m.player.progress.max_hp()), "whole again")
	check(m.player.progress.marks.has("cold_open"), "marked")
	check(m.player.progress.kills.is_empty(), "nothing counted against you")
	await stop(m)


func test_struck_down_wakes_marked_not_dead() -> void:
	var m := await start()
	m.start_cold_open()
	await frames(3)
	m.player.hp = 1.0
	m.player.safe = 0.0
	m.player.take_hit(999, m._cold.global_position, "the knight")
	await frames(3)
	check(m._cold == null, "the scene ends")
	check(m.player.hp > 0.0, "not left dead on the road")
	check(m.player.progress.marks.has("cold_open"), "marked")
	await stop(m)


func test_never_twice_and_never_for_a_veteran() -> void:
	var m := await start()
	check(not m._maybe_cold_open(), "headless: tests look at the village, no scene forced")
	m.player.progress.mark("cold_open")
	m.start_cold_open()
	m.end_cold_open()
	await frames(2)
	# the mark is kept in the save, so Continue never replays it
	var kept := m.snapshot()
	var n := await start()
	n.restore(kept)
	check(n.player.progress.marks.has("cold_open"), "the mark survives save and Continue")
	check(n._cold == null, "and no knight stands")
	await stop(n)
	await stop(m)


func test_an_old_save_loads_unmarked() -> void:
	var m := await start()
	var d := {"player": m.player.to_data()}
	m.restore(d)
	check(not m.player.progress.marks.has("cold_open"), "an older journey is untouched")
	check(m._cold == null, "no scene forced on it")
	await stop(m)


func test_the_fade_shuts_and_opens_at_the_web_pace() -> void:
	var f := Fade.new()
	add_child(f)
	var done := [0]
	f.then(func() -> void: done[0] += 1)
	check(f.busy(), "the eyes are shutting")
	f._process(0.1)
	near(f._face.color.a, 0.32, 0.001, "a tenth of a second is 3.2 of the fade, as the web game has it")
	same(done[0], 0, "nothing happens before the black")
	f._process(1.0)
	same(done[0], 1, "what was asked for happens behind the black, once")
	check(f.busy(), "and the eyes are opening again")
	f._process(1.0)
	check(not f.busy(), "open, and nothing stands over the game")
	same(done[0], 1, "and it does not happen twice")
	f.queue_free()


func test_b_opens_the_eyes_at_once() -> void:
	var f := Fade.new()
	add_child(f)
	var done := [0]
	f.then(func() -> void: done[0] += 1)
	f._process(0.1)
	f.finish() # B
	same(done[0], 1, "what was behind the black still happens")
	check(not f.busy(), "and the eyes are open now, not in a third of a second")
	f.finish()
	same(done[0], 1, "a second B does nothing twice")
	f.queue_free()


func test_b_on_the_kingsroad_skips_to_waking() -> void:
	var m := await start()
	m.start_cold_open()
	await frames(3)
	m._on_action("dodge", true) # B
	await frames(2)
	check(m._cold == null, "the scene is skipped")
	check(m.player.progress.marks.has("cold_open"), "and the waking is the same waking, marked")
	check(m.player.hp > 0.0, "whole, nothing counted against you")
	await stop(m)
