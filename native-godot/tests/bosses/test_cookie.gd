extends Fighter
## Cookie, played.


func test_a_careful_hero_wins() -> void:
	var m := await start()
	var b := await meet(m, "cookie")
	var began := [0, 0]
	Events.boss_ended.connect(func(_b: Node3D, won: bool) -> void: began[1] += 1 if won else 0)
	check(await duel(b), "Cookie falls (hero %d, Cookie %d, phase %d)" % [m.hero.hp, b.hp, b.phase])
	same(phases_seen, [1, 2, 3] as Array[int], "every phase is reached")
	check(tells > 8, "with warnings (%d)" % tells)
	await frames(5)
	check(Game.has_flag("cookie"), "the realm knows")
	same(count("key_cookie_core"), 1, "and pays")
	same(began[1], 1, "won, once")
	await all_clear(b)
	await frames(60 * 9)
	check(m.systems.boss_keeper.boss == null, "the ring is empty again")
	var words := await use_at(m.world.ring)
	check(words.contains("Bram"), "and offers the next (%s)" % words)
	await stop(m)


func test_a_still_hero_loses() -> void:
	var m := await start()
	var b := await meet(m, "cookie")
	check(await stand_still(b), "standing still is the end")
	await frames(60 * 5)
	same(b.moment, "asleep", "Cookie sits down again")
	same(b.hp, b.max_hp, "whole")
	check(not Game.has_flag("cookie"), "nothing is won")
	await stop(m)


func test_leaving_starts_it_over() -> void:
	var m := await start()
	var b := await meet(m, "cookie")
	await frames(150)
	check(b.fighting(), "the fight is on")
	b.take_hit(200, m.hero.global_position)
	m.hero.global_position = m.world.spawn
	await frames(60 * 4)
	same([b.moment, b.hp, b.phase], ["asleep", b.max_hp, 1], "it starts over")
	await stop(m)
