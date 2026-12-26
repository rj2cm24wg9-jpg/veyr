extends "res://tests/controller/pad_suite.gd"
## Low health and what has run out are marked on the bars, as in the web game (ui/healthLow.ts, staminaWinded.ts, emberSpent.ts).


func test_when_a_bar_is_marked_is_the_web_games_rule() -> void:
	for a: Array in [[29.9, 100.0, true], [30.0, 100.0, false], [0.1, 100.0, true], [0.0, 100.0, false], [5.0, 0.0, false]]:
		same(BarMark.is_due(a[0], a[1], true), a[2], "health %s of %s" % [a[0], a[1]])
	for a: Array in [[0.0, 100.0, true], [0.1, 100.0, false], [0.0, 0.0, false]]:
		same(BarMark.is_due(a[0], a[1], false), a[2], "stamina or ember %s of %s" % [a[0], a[1]])


func mark(bar: ProgressBar) -> BarMark:
	return bar.find_children("*", "BarMark", false, false)[0]


## Marked, and drawn so.
func marked(bar: ProgressBar) -> bool:
	var m := mark(bar)
	same(bar.get_theme_stylebox("fill") == m._marked.fill, m.on, "the look goes with the mark")
	return m.on


func fill(bar: ProgressBar) -> StyleBox:
	return bar.get_theme_stylebox("fill")


func test_the_bars_in_the_game() -> void:
	var m := await start()
	var p: Player = m.player
	var h: Hud = m.hud
	await frames(3)
	check(not marked(h._health) and not marked(h._breath), "nothing is marked on somebody well")
	var well := fill(h._health)
	p.hp = p.progress.max_hp() * 0.2
	var least := 1.0
	for i in 100:
		p.hp = p.progress.max_hp() * 0.2
		await frames(1)
		least = minf(least, h._health.modulate.a)
	check(marked(h._health), "low health is marked")
	near(least, BarMark.FAINT, 0.02, "and breathes")
	p.hp = p.progress.max_hp()
	await frames(3)
	check(not marked(h._health) and fill(h._health) == well and h._health.modulate.a == 1.0, "well again, the bar is as it was")
	p._spend(p.stamina, 0.5)
	await frames(2)
	check(marked(h._breath), "winded")
	await frames(120)
	check(p.stamina > 0.0 and not marked(h._breath), "and over as soon as some is back")
	await stop(m)


## The bar the row of a hero without ember hides stays away, and a foe's bar is not marked.
func test_what_is_not_marked() -> void:
	var m := await start()
	await frames(3)
	check(not m.hud._mana.is_visible_in_tree(), "nobody starts with ember")
	same(m.hud._boss.find_children("*", "BarMark", false, false).size(), 0, "a boss gives nothing away")
	await stop(m)
