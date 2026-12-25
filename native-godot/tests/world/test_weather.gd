extends Suite
## The sky's rules against the shipping game's own numbers, and what a player sees and hears of them.

## hour, cloud, precip, storm, fog, wind, freezing
const SEEN := [
	[77.9, 0.21916, 0, 0, 1, 0.33903, false],
	[101.3, 0, 0, 0, 0.99945, 0.43397, false],
	[34.2, 1, 0.99039, 0, 0.31693, 0.66206, false],
	[35.9, 1, 1, 0.19241, 0.32, 0.74369, false],
	[37.6, 1, 0.44668, 0, 0.14294, 0.54846, true],
	[44.4, 1, 1, 0.12431, 0.32, 0.59443, true],
	[156.6, 1, 1, 0.32769, 0.32, 0.71437, false],
	[219.5, 1, 1, 0.78497, 0.32, 0.7302, false],
	[255.2, 1, 1, 0.53232, 0.32, 0.70036, false],
]


func test_same_sky_as_the_web_game() -> void:
	# from web/src/game/systems/weather.ts, run with the same world and hours
	var land: Dictionary = GameData.table("world").climate.over
	var s := WeatherRules.seed_of("solo")
	for row: Array in SEEN:
		var w := WeatherRules.at(s, row[0], land)
		for i in 5:
			near(w[["cloud", "precip", "storm", "fog", "wind"][i]], row[1 + i], 0.0005, "hour %s, part %d" % [row[0], i])
		same(WeatherRules.freezing(s, row[0], land), row[6], "frost at hour %s" % row[0])


func test_rain_comes_in_slowly() -> void:
	var m := await start()
	var w: Weather = m.systems.weather
	w.turn("clear")
	same(Game.weather, "clear", "a clear sky")
	check(not w._rain.emitting, "nothing falls from it")
	var heard: Array[String] = []
	var hear := func(k: String) -> void: heard.append(k)
	Events.weather_changed.connect(hear)
	w.turn("rain", false)
	await frames(30)
	check(w.now.precip < 0.1, "half a second on it is not raining yet: %.2f" % w.now.precip)
	for i in 200:
		w.think(0.1)
	same(Game.weather, "rain", "twenty seconds on it is")
	check("rain" in heard, "and that is told")
	check(w._rain.emitting and not w._flakes.emitting, "drops fall, not flakes")
	check(w.wet > 0.4, "the ground is wet: %.2f" % w.wet)
	check(Kit.paint(Kit.THATCH).roughness < 0.8, "and shines")
	check((m.systems.daylight as Daylight).sky_now.cloud > 0.7, "under a grey sky")
	w.turn("snow")
	check(w._flakes.emitting and not w._rain.emitting, "in the cold it is snow")
	w.turn("clear")
	near(Kit.paint(Kit.THATCH).roughness, 0.92, 0.02, "dry again")
	Events.weather_changed.disconnect(hear)
	await stop(m)


func test_thunder_follows_lightning() -> void:
	var m := await start()
	var w: Weather = m.systems.weather
	w.turn("storm")
	var order: Array[String] = []
	var see := func(_n: float) -> void: order.append("light")
	var hear := func(_n: float) -> void: order.append("thunder")
	Events.lightning.connect(see)
	Events.thunder.connect(hear)
	w.strike(1.0)
	check((m.systems.daylight as Daylight).flash > 0.9, "the sky lights up")
	await frames(6)
	same(order, ["light"] as Array[String], "the light comes first")
	await frames(40)
	same(order, ["light", "thunder"] as Array[String], "then the thunder")
	Events.lightning.disconnect(see)
	Events.thunder.disconnect(hear)
	w.turn("clear")
	await stop(m)
