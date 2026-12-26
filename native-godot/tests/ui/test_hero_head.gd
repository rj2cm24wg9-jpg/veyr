extends "res://tests/controller/pad_suite.gd"
## The emblem, the name and the level over the bars, and a sign beside each, as in the web game (App.tsx .vm-id, .vm-vbar-tag).


func sign_of(bar: ProgressBar) -> TextureRect:
	return bar.get_parent().get_node("Sign")


func test_who_we_are() -> void:
	var was := Net.my_name
	var m := await start()
	var head: HeroHead = m.hud._head
	Net.my_name = "Rowan"
	await frames(2)
	same([head._name.text, m.hud._xp._level.text], ["Rowan", "Level 1"], "name and level")
	check(m.hud._xp._level.get_parent() == head and head.is_visible_in_tree(), "side by side")
	m.player.progress.xp = 150
	m.player.progress.changed.emit()
	await frames(2)
	same(m.hud._xp._level.text, "Level 2", "the level still follows")
	Net.my_name = was
	await stop(m)


func test_a_sign_goes_with_its_bar() -> void:
	var m := await start()
	await frames(3)
	var h: Hud = m.hud
	check(sign_of(h._health).is_visible_in_tree() and sign_of(h._breath).is_visible_in_tree(), "health and stamina have one")
	check(not sign_of(h._mana).is_visible_in_tree(), "no ember, no flame")
	m.player.progress.marks.append("ember")
	await frames(2)
	check(sign_of(h._mana).is_visible_in_tree() and h._mana.is_visible_in_tree(), "ember brings both")
	var well := sign_of(h._health).modulate
	m.player.hp = m.player.progress.max_hp() * 0.2
	await frames(3)
	same(Color(sign_of(h._health).modulate, 1.0), BarMark.RED, "low health marks the heart")
	m.player.hp = m.player.progress.max_hp()
	await frames(3)
	same(sign_of(h._health).modulate, well, "and well again it is as it was")
	await stop(m)


func test_it_fits_at_every_size() -> void:
	var was: int = Settings.value("hud_scale")
	var name_was := Net.my_name
	var m := await start()
	m.player.progress.marks.append("ember")
	Net.my_name = "W".repeat(Net.NAME_MAX)
	for size: int in [80, 100, 120, 140]:
		Settings.put("hud_scale", size)
		await frames(4)
		var head: Rect2 = m.hud._head.get_global_rect()
		check(get_viewport().get_visible_rect().encloses(head), "on the screen at %d%%" % size)
		check(head.encloses(m.hud._xp._level.get_global_rect()), "the longest name leaves the level its place at %d%%" % size)
		for bar: ProgressBar in [m.hud._health, m.hud._breath, m.hud._mana]:
			check(not head.intersects(bar.get_global_rect()) and bar.get_global_rect().end.x <= head.end.x + 1.0, "%d%%: the bars stand under it" % size)
			check(sign_of(bar).get_global_rect().end.x <= bar.get_global_rect().position.x, "%d%%: a sign is beside its bar" % size)
	Settings.put("hud_scale", was)
	Net.my_name = name_was
	await stop(m)
