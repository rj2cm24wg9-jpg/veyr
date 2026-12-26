extends Suite
## The sky's rules against the browser game's own numbers, and what the hero sees and is told of them.


## data/weather.json is three days over Hearthfen as web/src/game/systems/weather.ts itself gives them.
func test_same_sky_as_the_web_game() -> void:
	var seen: Dictionary = GameData.table("weather").samples
	var s := WeatherRules.seed_of(seen.seed_text)
	same(s, int(seen.seed), "a world's own number")
	for h in seen.over_hourly.size():
		var w := WeatherRules.at(s, h, GameData.table("world").climate.over)
		for part: String in w:
			near(w[part], seen.over_hourly[h][part], 0.00001, "%s at hour %d" % [part, h])


## atmosphere.ts: soakStep and lieStep.
func test_the_ground_soaks_fast_and_dries_slowly() -> void:
	near(Weather.soaked(0.0, 0.7, 5.0), 1.0 - exp(-1.0), 0.0001, "one soak")
	near(Weather.soaked(1.0, 0.0, 80.0), exp(-1.0), 0.0001, "one drying")
	near(Weather.laid(0.0, 0.7, true, 0.0, 25.0), 0.98 * (1.0 - exp(-1.0)), 0.0001, "snow settles")
	near(Weather.laid(0.8, 0.0, false, 0.0, 90.0), 0.8 * exp(-1.0), 0.0001, "and thaws")
	same(Weather.laid(0.9, 0.2, true, 0.0, 9.0), 0.9, "a light fall takes nothing away")


func test_rain_comes_in_slowly() -> void:
	var m := await start()
	var w: Weather = m.systems.weather
	w.turn("clear")
	await frames(14)
	check(not w._rain.visible and not w._snow.visible and not w._front.visible, "nothing falls from a clear sky")
	var told: Array[String] = []
	var hear := func(k: String) -> void: told.append(k)
	Events.weather_changed.connect(hear)
	w.turn("rain", false)
	await frames(30)
	check(w.now.precip < 0.1, "half a second on it hardly rains: %.2f" % w.now.precip)
	for i in 300:
		w.think(0.1)
	await frames(2)
	same(w.kind, "rain", "half a minute on it does")
	check("rain" in told, "and that is told")
	check(w._rain.visible and w._hits.visible and w._front.visible and not w._snow.visible, "drops fall, not flakes")
	check(w.wet > 0.8, "the ground is wet: %.2f" % w.wet)
	near(PaintedDusk.weather.cloud, 0.95, 0.05, "under a grey sky")
	w.turn("snow")
	await frames(2)
	check(w._snow.visible and not w._rain.visible and w.lying > 0.9, "in the cold it is snow, and it lies")
	w.turn("clear")
	await frames(2)
	check(w.wet == 0.0 and w.lying == 0.0 and not w._snow.visible, "and another day is dry")
	Events.weather_changed.disconnect(hear)
	await stop(m)
	check(PaintedDusk.weather.is_empty(), "it leaves with the world")


func test_no_rain_under_the_ground() -> void:
	var m := await start()
	var w: Weather = m.systems.weather
	check(w._is_open(m.player.global_position + Vector3.UP * 2.0), "the hero stands under the sky")
	var hill := m.world.site.global_position + Vector3(m.world.site.half_width().x, -6.0, m.world.site.half_width().y)
	check(not w._is_open(hill), "and not when six metres under the hill")
	await stop(m)


func test_lightning_stutters_and_lights_the_land() -> void:
	near(Weather.stroke(0.0), 1.0, 0.001, "bright as it lands")
	check(Weather.stroke(0.10) < 0.2 and Weather.stroke(0.115) > 0.6 and Weather.stroke(0.215) > 0.9, "three beats")
	same(Weather.stroke(1.5), 0.0, "and gone")
	var m := await start()
	var w: Weather = m.systems.weather
	w.turn("storm")
	var seen: Array[float] = []
	var see := func(near_: float) -> void: seen.append(near_)
	Events.lightning.connect(see)
	Sound.lightning.emit()
	await frames(1)
	check(seen.size() == 1 and w._bolt.visible and PaintedDusk.flash > 0.5, "a stroke is seen when Sound has its thunder on the way")
	await frames(90)
	check(not w._bolt.visible and PaintedDusk.flash == 0.0 and w._lens.color.a == 0.0, "and nothing of it stays")
	Events.lightning.disconnect(see)
	await stop(m)


## The picture the rain asks for roofs is of the village that stands.
func test_the_roofs_are_where_the_houses_are() -> void:
	var roofs := (load("res://art/look/roofs.png") as Texture2D).get_image()
	var high := func(x: float, z: float) -> float:
		var p := GameData.from_web(x, z)
		return roofs.get_pixel(int((p.x / 72.0 + 0.5) * roofs.get_width()), int((p.z / 72.0 + 0.5) * roofs.get_height())).r * 16.0
	for h: Array in Hearthfen.HOUSES:
		check(high.call(h[0], h[1]) > 3.0, "a roof over the house at %s, %s: %.1f m" % [h[0], h[1], high.call(h[0], h[1])])
	check(high.call(1.5, -22.0) < 0.1, "none over the road")
