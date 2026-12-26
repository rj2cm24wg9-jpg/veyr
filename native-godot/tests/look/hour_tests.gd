extends "res://tests/play_tests.gd"
## The light by the hour against the browser game's own (tests/look/hour_golden.json, made by tools/look/hour.mjs).
##   godot --headless --fixed-fps 60 --path native-godot res://tests/look/hour_tests.tscn

const NEAR := 0.01


func test_the_light_is_the_browser_games() -> void:
	var rows: Array = (load("res://tests/look/hour_golden.json") as JSON).data
	check(rows.size() > 300, "the golden table is there")
	var l := HourLight.new()
	var skies: Dictionary = GameData.table("world").skies
	for r: Dictionary in rows:
		l.at(r.hour, int(r.day), r.zone, r.region == "forest", skies[r.weather])
		var where := "%s %s %s at %s" % [r.zone, r.region, r.weather, r.hour]
		for pair: Array in [["night", l.night], ["sun_i", l.sun_i], ["hemi_i", l.hemi_i], ["env_i", l.env_i], ["fill", l.fill], ["exposure", l.exposure], ["density", l.density], ["glow_k", l.glow_k],
				["moon_angle", l.moon_angle], ["moon_lit", l.moon_lit], ["lamps", l.lamps], ["mood", l.mood]]:
			_near(pair[1], r[pair[0]], "%s: %s" % [where, pair[0]])
		for pair: Array in [["sun", l.sun], ["sky", l.sky], ["ground", l.ground], ["fog", l.fog], ["glow", l.glow], ["env_up", l.env_up]]:
			var c: Color = pair[1]
			for i in 3:
				_near(c[i], r[pair[0]][i], "%s: %s %d" % [where, pair[0], i])
		check(l.to_sun.distance_to(_way(r.to_sun)) < 0.002, "%s: the sun stands at %s, not %s" % [where, l.to_sun, _way(r.to_sun)])
		check(l.key.distance_to(_way(r.key)) < 0.002, "%s: the light comes from %s, not %s" % [where, l.key, _way(r.key)])
		for pair: Array in [["dome", l.dome], ["dusk", l.dusk], ["moon", l.moon], ["stars", l.stars]]:
			_near(pair[1], r.phase[pair[0]], "%s: %s" % [where, pair[0]])
		for pair: Array in [["radius", l.disc.x], ["ember", l.disc.y], ["seen", l.disc.z], ["glow", l.disc.w], ["height", l.disc_y]]:
			_near(pair[1], r.disc[pair[0]], "%s: disc %s" % [where, pair[0]])
		for pair: Array in [["sat", l.saturation], ["contrast", l.contrast], ["vignette", l.vignette], ["bloom", l.bloom], ["lift", l.lift]]:
			_near(pair[1], r.grade[pair[0]], "%s: grade %s" % [where, pair[0]])
		for i in 3:
			_near(l.tint[i], r.grade.tint[i], "%s: tint %d" % [where, i])


func _way(v: Array) -> Vector3:
	return Vector3(-v[0], v[1], -v[2])


func _near(got: float, want: float, what: String) -> void:
	check(absf(got - want) <= maxf(absf(want) * NEAR, 0.0005), "%s is %f, not %f" % [what, got, want])


func test_the_light_follows_the_clock() -> void:
	var m: Main = await start()
	var dusk: PaintedDusk = m.world.find_children("*", "PaintedDusk", true, false)[0]
	Game.hour = 13.0
	await frames(20)
	var sun: DirectionalLight3D = dusk.get_node("Sun")
	var noon := sun.global_basis.z
	check(noon.y > 0.5, "at 13 h the sun stands high: %s" % noon)
	check(absf(sun.light_energy * PI - dusk.light.sun_i) < 0.001 and sun.light_energy > 0.5, "and shines")
	Game.hour = 13.4 # less than a jump: it is walked, not leapt
	await frames(8)
	check(dusk._moving, "a small step of the clock is eased")
	await frames(400)
	check(sun.global_basis.z.angle_to(noon) > 0.05, "the light has moved with the hour")
	Game.hour = 1.0
	await frames(20)
	check(sun.global_basis.z.y > 0.2, "after dark the moon gives the one light with a shadow")
	var shade := (dusk.light.sky * dusk.light.hemi_i / PI + dusk.light.env_up * dusk.light.env_i).get_luminance()
	check(shade > 0.02 and dusk._env.ambient_light_energy > 0.5, "the night is not black: %f" % shade)
	await frames(60) # a flame takes 0.9 s to grow
	var own: Array[Node] = []
	own.append_array((m.world.find_children("*", "Lamplight", true, false)[0] as Lamplight).lights) # these are lit in turn, and flicker
	var lamps := get_tree().get_nodes_in_group(&"lamps") + own
	check(lamps.size() >= 16 + 1 and lamps.all(func(l: Light3D) -> bool: return l.visible and l.light_energy * PI > (7.05 if l in own else 9.99) and l.light_energy * PI < 10.01), "every lamp burns")
	Game.hour = 12.0
	await frames(20)
	check(lamps.all(func(l: Light3D) -> bool: return not l.visible), "and none by day")
	check(is_equal_approx(Game.hour, 12.0) or Game.hour > 12.0, "looking at the clock does not move it")
	await stop(m)


func test_nothing_is_done_while_the_clock_stands() -> void:
	Game.hour = 15.0
	Game.zone = "over"
	var dusk := PaintedDusk.new()
	add_child(dusk)
	dusk.look(0.1)
	var shown := dusk.shown
	var painted := dusk.painted
	var before := Performance.get_monitor(Performance.OBJECT_COUNT)
	var memory := OS.get_static_memory_usage()
	for i in 500:
		dusk.look(0.1)
	same(dusk.shown, shown, "nothing was set again")
	same(dusk.painted, painted, "nor the light of the sky painted again")
	same(Performance.get_monitor(Performance.OBJECT_COUNT), before, "nor anything made")
	check(OS.get_static_memory_usage() - memory < 2048, "nor memory taken: %d bytes" % (OS.get_static_memory_usage() - memory))
	Game.hour = 15.02 # one look moves it a little; the sky's light is not painted again for so little
	dusk.look(0.1)
	check(dusk.shown > shown, "a minute later the light is shown anew")
	same(dusk.painted, painted, "with the same painting")
	dusk.free()


func test_an_evening_costs_little() -> void:
	Game.hour = 17.0
	var dusk := PaintedDusk.new()
	add_child(dusk)
	var painted := dusk.painted
	var worst := 0
	var t := Time.get_ticks_usec()
	for i in 100: # ten seconds of it
		Game.hour += 0.03
		var one := Time.get_ticks_usec()
		dusk.look(0.1)
		worst = maxi(worst, Time.get_ticks_usec() - one)
	t = Time.get_ticks_usec() - t
	print("  a hundred looks through dusk: %.1f ms in all, %.2f ms the longest; the sky's light painted %d times" % [t / 1000.0, worst / 1000.0, dusk.painted - painted])
	check(t < 60000, "a hundred looks cost %.1f ms" % (t / 1000.0))
	check(dusk.painted - painted in range(5, 60), "the sky's light is painted now and then, not at every look: %d" % (dusk.painted - painted))
	dusk.free()


## The light of the open sky on what looks up and what stands upright, as measured in the browser game itself: a white card
## in its own sky, without the lamp of the hemisphere. In the Compatibility renderer this is what the shade is lit with.
const SKY_ON_A_CARD := {
	13.0: [[0.0957, 0.255, 0.5779], [0.102, 0.205, 0.356]], 17.0: [[0.0876, 0.2176, 0.4821], [0.121, 0.210, 0.330]],
	18.6: [[0.0673, 0.1346, 0.2799], [0.094, 0.143, 0.211]], 20.0: [[0.1514, 0.1431, 0.317], [0.088, 0.082, 0.175]],
	22.0: [[0.1442, 0.1364, 0.3027], [0.078, 0.074, 0.165]],
}


func test_the_open_sky_lights_as_measured() -> void:
	for h: float in SKY_ON_A_CARD:
		var l := HourLight.new().at(h, 0)
		for i in 2:
			var got := PaintedDusk.from_sky(l, 1.0 - i, false)
			var want: Array = SKY_ON_A_CARD[h][i]
			for k in 3:
				check(absf(got[k] / want[k] - 1.0) < 0.1, "at %s, %s, part %d: %.3f for %.3f" % [h, ["up", "aside"][i], k, got[k], want[k]])
