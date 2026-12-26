extends Suite
## The day goes round in the running game: its pace, its light, what a save keeps of it, and the bell that rings by it.


func test_an_hour_lasts_ninety_seconds() -> void:
	var m := await start()
	Game.day = 1
	Game.hour = 23.99
	await frames(540) # nine seconds: a tenth of an hour. More than that, and two clocks run
	near(Game.hour, 0.09, 0.003, "past midnight")
	same(Game.day, 2, "and the next day")
	m.show_screen("pause")
	var stood := Game.hour
	await frames(60)
	same(Game.hour, stood, "alone, time stands while the menu is open")
	m.show_screen("")
	await stop(m)


func test_the_light_goes_with_it() -> void:
	var m := await start()
	var dusk: PaintedDusk = m.world.find_children("*", "PaintedDusk", true, false)[0]
	var lamps := get_tree().get_nodes_in_group(&"lamps")
	check(lamps.size() > 5, "there are lamps")
	var seen := {}
	for h: float in [7.3, 12.5, 19.4, 23.0]:
		Game.hour = h
		await frames(3)
		var lens := dusk._env.tonemap_exposure
		seen[h] = [dusk._sun.basis.z.y, dusk._sun.light_energy * lens, dusk._env.ambient_light_energy * lens]
		same(lamps.all(func(l: Light3D) -> bool: return l.visible), h > 19.0, "the lamps at %s" % h)
	check(seen[12.5][0] > seen[7.3][0] and seen[7.3][0] > seen[19.4][0], "the sun climbs and sinks: %s" % seen)
	check(seen[23.0][1] < seen[12.5][1] * 0.6 and seen[23.0][2] > 0.02, "night is darker, not black: %s" % seen)
	await stop(m)


func test_a_save_keeps_the_hour() -> void:
	var m := await start()
	Game.day = 3
	Game.hour = 18.25
	var kept: Dictionary = JSON.parse_string(JSON.stringify(m.snapshot()))
	Game.day = 9
	Game.hour = 2.0
	m.restore(kept)
	check(Game.day == 3 and is_equal_approx(Game.hour, 18.25), "the day and hour are back")
	for bad: Variant in [null, [1], ["a", 2], [0, 5.0], [1, 24.0], {}]:
		kept.clock = bad
		m.restore(kept)
		check(Game.day == 1 and Game.hour == Main.MORNING, "from %s it is the first morning" % [bad])
	kept.erase("clock")
	m.restore(kept)
	same(Game.hour, Main.MORNING, "an older save begins in the morning")
	Game.hour = 21.0
	m._begin_again()
	same(Game.hour, Main.MORNING, "and so does a new journey")
	await stop(m)


## The running game's own clock carries the bell past each of its hours: from a minute before to a minute after.
func test_the_later_tolls_ring_by_the_clock() -> void:
	var m := await start()
	var bell := m.second_bell
	m.player.progress.live("bell")
	m.player.global_position = m.world.bell + Vector3(2, 0.3, 2)
	for h: float in GameData.story.tolls:
		bell.begin()
		Game.hour = h - 0.02
		await frames(60)
		check(bell._swing == 0.0 and bell.bowl_out, "at %s it hangs still, and the second bowl is laid" % h)
		m.hud.hush(true)
		await frames(90)
		check(bell._swing > 0.0 and bell._pulse >= 0.0, "it rings at %s" % h)
		check(GameData.story.words.toll in str(m.hud.find_children("*", "Label", true, false).filter(func(l: Label) -> bool: return l.is_visible_in_tree()).map(func(l: Label) -> String: return l.text)), "and it is read")
		await frames(60 * 10)
		check(not bell.bowl_out, "then she takes the bowl away")
	await stop(m)


func test_each_rings_once_a_day() -> void:
	var rung := 0
	var hour := 0.0
	for i in 24 * 90 * 60: # a day and a night at sixty pictures a second
		var next := fmod(hour + 1.0 / 60.0 / PaintedDusk.HOUR, 24.0)
		rung += int(SecondBell.tolls(hour, next))
		hour = next
	same(rung, 3, "three in a day and a night")
