extends Suite
## The clock, and the light that follows it.


func test_the_clock_turns() -> void:
	var m := await start()
	var d: Daylight = m.systems.daylight
	m.systems.weather.turn("clear")
	var struck: Array[int] = []
	var hear := func(h: int) -> void: struck.append(h)
	Events.hour_struck.connect(hear)
	d.set_clock(23.99, 1)
	await frames(120) # two seconds are 0.022 of an hour
	near(Game.hour, 0.012, 0.01, "ninety seconds make an hour, and midnight comes round")
	same(Game.day, 2, "and with it the next day")
	check(struck.has(23) and struck.has(0), "the hours are struck: %s" % [struck])
	Events.hour_struck.disconnect(hear)
	await stop(m)


func test_the_light_follows_the_hour() -> void:
	var m := await start()
	var d: Daylight = m.systems.daylight
	m.systems.weather.turn("clear")
	d.set_clock(12.5)
	var noon := d.sun.light_energy
	check(d.night < 0.01 and d.lamps < 0.01, "noon is day, and the lamps are out")
	check(-d.sun.basis.z.y < -0.5, "the sun is high")
	d.set_clock(19.6)
	check(d.lamps > 0.2, "lamps are lit at dusk: %.2f" % d.lamps)
	d.set_clock(0.5)
	check(d.night > 0.99 and d.lamps > 0.95, "midnight is night")
	check(d.sun.light_energy > 0.05 and d.sun.light_energy < noon * 0.5, "the moon is there and is no sun: %.2f" % d.sun.light_energy)
	check(d.env.ambient_light_energy > 0.2, "a night can still be walked: %.2f" % d.env.ambient_light_energy)
	var lit := m.world.find_children("*", "DirectionalLight3D", true, false).size()
	same(lit, 1, "there is one sun: the land's own has given way")
	await stop(m)


func test_the_hour_is_kept() -> void:
	var m := await start()
	m.systems.daylight.set_clock(3.25, 4)
	m.world.site.dig_at(GameData.from_web(Hearthfen.DIG_AT.x - 12.5, 0) + Vector3(0, 1.3, 0), 1.45, 9)
	var d := m.snapshot()
	m.systems.daylight.set_clock(12.0, 1)
	m.restore(d)
	near(Game.hour, 3.25, 0.05, "the hour comes back with the save")
	same(Game.day, 4, "and the day")
	await stop(m)
