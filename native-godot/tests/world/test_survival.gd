extends Suite
## Hunger, meals and waking, as a player meets them.


func test_hunger() -> void:
	var m := await start()
	var s: Survival = m.systems.survival
	s.food = 100.0
	for i in 120:
		s.think(0.5)
	near(s.food, 97.5, 0.05, "a minute's walk is two and a half")
	near(Play.view.food, s.food, 0.05, "and the meter shows it")
	s.food = 80.0
	m.hero.hp = 50.0
	s.think(1.0)
	near(m.hero.hp, 53.0, 0.01, "well fed, wounds close at three a second")
	s.food = 10.0
	m.hero.hp = 27.0
	for i in 10:
		s.think(1.0)
	near(m.hero.hp, m.hero.max_hp() * 0.25, 0.01, "starving bleeds, but never past a quarter")
	await stop(m)


func test_a_meal() -> void:
	var m := await start()
	var s: Survival = m.systems.survival
	s.food = 40.0
	s._keep()
	await give("cons_bread", 2)
	m.hero.hp = 60.0
	for i: Dictionary in Play.items():
		if i.def == "cons_bread":
			m.hero.use(i.uid)
			break
	near(s.food, 64.0, 0.2, "bread is worth twenty-four")
	check(m.hero.hp > 60.0, "and mends")
	same(count("cons_bread"), 1, "one is gone")
	near(LocalRealm.from_data(Play.realm.to_data()).food, 64.0, 0.2, "the realm keeps it")
	s.food = 100.0
	m.hero.hp = m.hero.max_hp()
	s._keep()
	check((await Play.ask("use", {"uid": Play.items().filter(func(i: Dictionary) -> bool: return i.def == "cons_bread")[0].uid})).has("error"), "too full to eat")
	await stop(m)


func test_waking_is_never_hungry() -> void:
	var m := await start()
	var s: Survival = m.systems.survival
	s.food = 3.0
	m.hero.take_hit(9999, m.hero.global_position + Vector3.BACK)
	await frames(170)
	check(m.hero.hp > 0.0, "the hero wakes")
	check(s.food >= 49.0, "with something eaten: %.0f" % s.food)
	await stop(m)
