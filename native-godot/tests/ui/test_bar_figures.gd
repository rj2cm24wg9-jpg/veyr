extends "res://tests/controller/pad_suite.gd"
## What is left stands in figures on the health, stamina and ember bars, as in the web game (App.tsx Bar).


func figures(m: Main) -> BarFigures:
	return m.hud.find_children("*", "BarFigures", true, false)[0]


func test_part_of_a_point_is_a_point() -> void:
	for a: Array in [[45.2, 100.0, "46/100"], [45.0, 100.0, "45/100"], [0.0, 30.0, "0/30"], [0.3, 1288.0, "1/1288"]]:
		same(BarFigures.told(a[0], a[1]), a[2], "%s of %s" % [a[0], a[1]])


func test_they_go_when_there_is_nothing_to_tell() -> void:
	var m := await start()
	var f := figures(m)
	await frames(10)
	var health := f._words[0]
	near(health.modulate.a, 0.0, 0.01, "a full bar has none")
	near(m.hud._health.self_modulate.a, BarFigures.CALM, 0.01, "and is a shade calmer")
	m.player.hp = m.player.progress.max_hp() - 9.5
	await frames(20)
	same([health.text, health.modulate.a], ["%d/%d" % [m.player.progress.max_hp() - 9, m.player.progress.max_hp()], 1.0], "hurt, it says how much is left")
	m.player.hp = m.player.progress.max_hp()
	await frames(60)
	near(health.modulate.a, 1.0, 0.01, "well again, it stays to be read")
	await frames(90)
	near(health.modulate.a, 0.0, 0.01, "and goes")
	f.fight = func() -> bool: return true
	await frames(30)
	near(health.modulate.a, 1.0, 0.01, "a fight shows it on a full bar too")
	await stop(m)


func test_they_can_be_read_at_every_size() -> void:
	var m := await start()
	var f := figures(m)
	var was: int = Settings.value("hud_scale")
	m.player.progress.marks.append("ember")
	f.set_process(false)
	for size: int in [80, 100, 120, 140]:
		Settings.put("hud_scale", size)
		for i in 3:
			f._words[i].text = "1288/1288"
			f._words[i].modulate.a = 1.0
		await frames(3)
		for i in 3:
			var l := f._words[i]
			var bar := f._bars[i].get_global_rect()
			var at := l.get_global_rect()
			check(l.get_theme_font_size("font_size") >= HudLayout.TEXT, "large enough at %d%%" % size)
			check(at.position.x >= bar.position.x and at.end.x <= bar.end.x, "bar %d holds the longest at %d%%" % [i, size])
			near(at.get_center().y, bar.get_center().y, 1.0, "in its middle")
			# the capitals of this font are under two thirds of its size
			check(bar.size.y >= l.get_theme_font_size("font_size") * 0.66, "the digits stand inside the bar")
	Settings.put("hud_scale", was)
	await stop(m)
