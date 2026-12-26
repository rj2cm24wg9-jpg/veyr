extends Suite
## What a fight tells the player: a blow at the edges of the picture, how many healing things are left, what felled them.


func edge(m: Main) -> HurtEdge:
	return m.hud.find_children("*", "HurtEdge", true, false)[0]


func said(m: Main) -> Array[String]:
	var out: Array[String] = []
	m.player.said.connect(func(t: String) -> void: out.append(t))
	return out


func shown(m: Main, words: String) -> bool:
	return m.hud.find_children("*", "Label", true, false).any(func(l: Label) -> bool:
		return l.is_visible_in_tree() and l.text.contains(words))


func test_a_blow_reddens_the_edges_for_half_a_second() -> void:
	var m := await start()
	check(not edge(m).visible, "nothing before a blow")
	m.player.take_hit(5, m.player.global_position + Vector3.FORWARD, "Goblin")
	await frames(3)
	check(edge(m).visible, "red after it")
	near(edge(m).modulate.a, 0.55, 0.01, "as strong as on the web")
	check(edge(m).get_global_rect().is_equal_approx(m.hud._page.get_viewport_rect()), "over the whole picture: %s" % edge(m).get_global_rect())
	check(edge(m).get_index() <= 1, "under everything that is read: %d" % edge(m).get_index())
	await frames(40)
	check(not edge(m).visible, "and gone again")
	await stop(m)


func test_low_health_beats() -> void:
	var m := await start()
	m.player.hp = m.player.progress.max_hp() * 0.2
	var most := 0.0
	var least := 1.0
	for i in 75:
		await frames(1)
		most = maxf(most, edge(m).modulate.a)
		least = minf(least, edge(m).modulate.a)
	near(most, 0.4, 0.02, "at its strongest")
	near(least, 0.0, 0.02, "and at its faintest")
	m.player.hp = m.player.progress.max_hp() * 0.31
	await frames(2)
	check(not edge(m).visible, "not above three tenths")
	await stop(m)


func test_a_bandage_first_then_the_weakest() -> void:
	var m := await start()
	var p: VillageHero = m.player
	var others: Array = GameData.items.values().filter(func(d: Dictionary) -> bool:
		return d.kind == "consumable" and d.heal > 0 and d.id != "cons_bandage")
	others.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.heal < b.heal)
	var weak: Dictionary = others[0]
	var strong: Dictionary = others[-1]
	check(weak.heal < strong.heal, "two that differ")
	JourneyAid.empty()
	for id: String in [strong.id, weak.id, "cons_bandage"]:
		JourneyAid.give(id)
	var words := said(m)
	for want: String in ["cons_bandage", weak.id, strong.id]:
		p.hp = 1.0
		check(p.bag.count_of(want) == 1 and p.heal() and p.bag.count_of(want) == 0, "takes " + want)
	check(words.size() == 3 and words[0].begins_with("Bandaged. +") and words[1].contains(weak.name) and words[2].begins_with("Bandaged. +"), "and says what was taken, in the web game's words: %s" % [words])
	p.hp = 1.0
	check(not p.heal() and words[-1].begins_with("Nothing to heal with"), "none left")
	await stop(m)


func test_told_what_felled_them() -> void:
	var m := await start()
	for blow: Array in [["Goblin", "Felled by Goblin."], ["", "The forest keeps what it takes"]]:
		m.player.hp = 1.0
		m.player.take_hit(50, m.player.global_position + Vector3.FORWARD, blow[0])
		await frames(2)
		check(shown(m, "You fell.") and shown(m, blow[1]), "said: " + blow[1])
		await frames(240) # whoever has just got up is not struck at once
		check(m.player.hp == m.player.progress.max_hp() and shown(m, "Hearthfen. Still breathing."), "and up again, and told so")
	await stop(m)


func test_foes_have_names() -> void:
	for kind: String in GameData.foes:
		var f := SliceFoe.make(kind, Vector3.ZERO, null)
		check(f.called() != "", kind)
		f.free()
	for id: String in ["cookie", "bram"]:
		var f := SliceFoe.make("goblin", Vector3.ZERO, null, id)
		check(f.called() == GameData.bosses[id].name, id)
		f.free()
