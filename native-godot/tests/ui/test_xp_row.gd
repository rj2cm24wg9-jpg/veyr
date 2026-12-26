extends Suite
## The level bar: its numbers against the live game's own rules (web/src/ui/xpLabel.ts), and that it stays in sight.


## The colour of what the bar really draws.
func drawn(bar: XpRow) -> Color:
	return bar._bar.get_theme_stylebox("fill").get("bg_color")


func test_it_counts_from_the_level_reached() -> void:
	var p := Progress.new()
	# xp -> level, what is said, full, near: xpLabel, xpFill and xpNearLevel by hand from the levels 0, 100, 260, 490
	for row: Array in [[0, 1, "0 / 100 XP", 0.0, false], [89, 1, "89 / 100 XP", 0.89, false], [90, 1, "90 / 100 XP", 0.9, true], [99, 1, "99 / 100 XP", 0.99, true],
			[100, 2, "0 / 160 XP", 0.0, false], [130, 2, "30 / 160 XP", 0.1875, false], [244, 2, "144 / 160 XP", 0.9, true], [260, 3, "0 / 230 XP", 0.0, false]]:
		p.xp = row[0]
		var bar := XpRow.new()
		bar.progress = p
		add_child(bar)
		same([p.level(), bar._level.text, bar._count.text, bar._near], [row[1], "Level %d" % row[1], row[2], row[4]], "%d XP" % row[0])
		near(bar._bar.ratio, row[3], 0.001, "%d XP fills" % row[0])
		same(drawn(bar), Ui.GOLD if row[4] else XpRow.FILL, "%d XP: its colour" % row[0])
		bar.free()


func test_the_last_level_says_so() -> void:
	var p := Progress.new()
	p.xp = int(GameData.level_xp[-1]) + 5000
	var bar := XpRow.new()
	bar.progress = p
	add_child(bar)
	same([bar._count.text, bar._bar.ratio, bar._near], ["MAX", 1.0, false], "full, and not on its way anywhere")
	bar.free()


func test_it_stays_and_follows() -> void:
	var m := await start()
	await frames(60 * 8)
	check(m.hud._xp.is_visible_in_tree(), "there without anything having been earned for a while")
	m.player.progress.gain(95)
	await frames(2)
	same(m.hud._xp._count.text, "95 / 100 XP", "at once")
	check(m.hud._xp._near, "and nearly there")
	same(drawn(m.hud._xp), Ui.GOLD, "in gold, in the HUD as it is drawn")
	m.player.progress.gain(10)
	await frames(2)
	same([m.hud._xp._level.text, m.hud._xp._count.text, m.hud._xp._near], ["Level 2", "5 / 160 XP", false], "over the step")
	same(drawn(m.hud._xp), XpRow.FILL, "and no longer gold")
	m.hud.boss(m.boss)
	await frames(2)
	check(m.hud._xp.is_visible_in_tree(), "in a fight too")
	m.show_screen("bag")
	await frames(2)
	check(not m.hud._xp.is_visible_in_tree() and m.hud._notice.text.begins_with("Level 2   5 / 160 XP"), "a page has the same words: " + m.hud._notice.text)
	await stop(m)


func test_crowns_stay_in_sight() -> void:
	var m := await start()
	m.player.progress.crowns = 47
	m.player.progress.changed.emit()
	await frames(60 * 8)
	var c := m.hud._xp._purse
	check(c.is_visible_in_tree() and c._count.text == "47", "long after they changed: " + c._count.text)
	m.hud.boss(m.boss)
	await frames(2)
	check(c.is_visible_in_tree(), "in a fight too")
	m.show_screen("bag")
	await frames(2)
	check(not c.is_visible_in_tree() and m.hud._notice.text.ends_with("47 crowns"), "a page says it in words: " + m.hud._notice.text)
	await stop(m)


func test_the_row_holds_the_longest_numbers() -> void:
	var m := await start()
	var window := get_window().size
	get_window().size = Vector2i(1280, 720)
	m.player.progress.crowns = 123456
	m.player.progress.xp = int(GameData.level_xp[-2]) + 12
	m.player.progress.changed.emit()
	for size: Array in [[80, 5], [100, 5], [120, 10], [140, 5], [140, 10]]:
		Settings.put("hud_scale", size[0])
		Settings.put("safe_area", size[1])
		await frames(5)
		var row := m.hud._xp
		var what := "text %d%%, edges %d%%" % size
		check(row.size.x <= m.hud._card.size.x + 0.5, "%s: no wider than the step below: %s" % [what, row.size])
		var parts: Array[Rect2] = [row._level.get_global_rect(), row._purse.get_global_rect(), row._count.get_global_rect(), row._bar.get_global_rect(), m.hud._card.get_global_rect()]
		for i in parts.size():
			for k in i:
				check(not parts[i].grow(-0.5).intersects(parts[k].grow(-0.5)), "%s: part %d is clear of part %d" % [what, i, k])
	Settings.put("hud_scale", 100)
	Settings.put("safe_area", 5)
	get_window().size = window
	await stop(m)


## The banner, the gold, the healing and the sound are the story's (tests/story); here, that nobody misses them.
func test_a_level_reached_in_a_boss_fight_is_told_after_it() -> void:
	var m := await start()
	var p := m.player
	p.global_position = m.boss.global_position + Vector3(0, 0.2, 6)
	for i in 300:
		if m.hud._boss.visible:
			break
		await frames(1)
	check(m.hud._boss.visible, "Cookie has seen the hero")
	p.hp = 20.0
	p.progress.gain(100)
	for i in 20:
		if m.story._level == 2:
			break
		await frames(1)
	check(m.story._level == 2 and p.hp > 60.0, "whole again at once: %s" % p.hp)
	for i in 60 * 6:
		p.hp = p.progress.max_hp() # the fight itself is not looked at
		if not m.hud._boss.visible:
			break
		await frames(1)
	check(m.hud._boss.visible and not m.hud._banner.visible, "nothing over the fight")
	p.global_position = p.home
	for i in 60 * 12:
		if not m.hud._boss.visible:
			break
		await frames(1)
	await frames(2)
	check(m.hud._banner.visible and (m.hud._banner_rows.get_child(0) as Label).text == "Level 2", "told once it is over")
	same(m.hud._banner_rows.get_child_count(), 2, "and no empty line under it")
	await frames(60 * 6)
	check(not m.hud._banner.visible, "and gone again")
	await stop(m)
