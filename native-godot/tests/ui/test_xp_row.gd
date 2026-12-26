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
