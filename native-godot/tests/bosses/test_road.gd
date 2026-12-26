extends Suite
## The way from one boss to the next: his prizes, his flag, the card, the mark, and the next one waiting where he lives.


func test_from_cookie_to_the_next() -> void:
	var m := await start()
	var p: VillageHero = m.player
	JourneyAid.past_tanic()
	p.progress.live("knocks")
	for stage: String in ["read", "talked", "ember"]:
		p.progress.mark(stage)
	m._objective()
	same(m._road().title, "Answer Cookie", "the road leads to Cookie")
	same(m.lair("cookie"), m.world.ring, "in his ring")
	var had := p.progress.crowns
	m.boss.take_hit(999999, p.global_position)
	await frames(3)
	same([p.bag.count_of("wpn_cookie_blade"), p.bag.count_of("wpn_cookie_pick"), p.bag.count_of("key_cookie_core")], [1, 1, 1], "his prizes")
	var said := Fx._numbers.filter(func(l: Label3D) -> bool: return l.visible and l.text.contains("Cookie"))
	said.sort_custom(func(a: Label3D, b: Label3D) -> bool: return a.position.y < b.position.y)
	check(said.size() >= 2, "each is named over the hero")
	for i in range(1, said.size()):
		check(said[i].position.y - said[i - 1].position.y > 0.25, "and can be read: %s over %s" % [said[i].text, said[i - 1].text])
	var quest: Dictionary = GameData.quest("q_cookie").rewards
	same(p.progress.crowns - had, 80 + int(quest.crowns), "and his crowns, with the pay of the road's own quest")
	same(p.progress.next_boss(), "bram", "Bram is next")
	var card := m._road()
	same(card, Main.ROADS.bram, "and the card says so")
	if Main.BUILT.has("bram"):
		check(m.boss is Bram and m.boss.boss_id == "bram", "he waits")
		check(m.world.places.has("bram") and m.lair("bram").distance_to(GameData.from_web(40, 114) + Vector3(0, m.lair("bram").y, 0)) < 0.5, "at the ruined shrine")
		var land: Variant = m.world.site.get("land")
		check(land != null, "the land there can be dug")
		if land:
			var grove: Vector3 = m.lair("bram")
			same(land.field.holds.why(Vector2(grove.x + 8.0, grove.z), 1.0), LandHolds.PLACE, "but not his grove")
		var stood := m.boss.global_position
		check(stood.distance_to(m.lair("bram")) < 4.0, "beside its altar")
		await frames(120)
		check(m.boss.global_position.distance_to(stood) < 0.5, "and stays there while nobody is near: %s" % m.boss.global_position)
		m.set_down(m.lair("bram") + Vector3(0, 0.3, 6), m.player.yaw)
		await frames(2)
		m.boss.take_hit(999999, p.global_position)
		check(m.boss.alive(), "nobody strikes him while he kneels or speaks")
		for i in 400:
			if (m.boss as Bram).now > Bram.INTRO:
				break
			p.hp = 100.0
			await frames(1)
		m.boss.take_hit(999999, p.global_position)
		await frames(3)
		check(p.progress.flags.has("bram") and p.bag.count_of("wpn_bram_maul") == 1, "his maul and his flag")
		same(p.progress.next_boss(), "shift_below", "and then the Shift Below")
	Main.saving = true
	Game.keeps = true
	same(m.save(), OK, "kept")
	await stop(m)
	m = await start()
	Main.saving = false
	await frames(3)
	check(m.player.progress.flags.has("cookie") and (m.boss == null or not is_instance_valid(m.boss) or m.boss.boss_id != "cookie"), "it is kept: Cookie does not stand up again")
	await stop(m)


## In a friend's world the card and the mark lead only to a boss who stands there.
func test_a_guest_who_is_further_along() -> void:
	var m := await start()
	var p: VillageHero = m.player
	JourneyAid.past_tanic()
	p.progress.live("knocks")
	for stage: String in ["read", "talked", "ember"]:
		p.progress.mark(stage)
	m.coop.visiting = true # the host's Cookie still stands
	Game.at_once("felled", {"boss": "cookie"})
	m._point()
	same([m._road().title, m._road().where], [Main.ROADS.bram.title, "He waits in your own world"], "a guest past Cookie is told where Bram is")
	check(m.hud._mark.at == null, "and no mark leads to an empty grove")
	m._call_foes()
	await frames(2)
	m._point()
	same(m._road(), Main.ROADS.bram, "once the host's Bram stands there, the card leads to him")
	same(m.hud._mark.at, m.lair("bram"), "and the mark")
	JourneyAid._reach(func(r: Realm) -> void: r.world.flags.erase(GameData.bosses.cookie.flag))
	p.progress._show() # and the other way round
	m._point()
	same([m._road().title, m._road().where], ["Answer Cookie", "He waits in your own world"], "a guest behind the host is told where Cookie is")
	check(m.hud._mark.at == null, "with no mark on an empty ring")
	m.coop.visiting = false
	await stop(m)
