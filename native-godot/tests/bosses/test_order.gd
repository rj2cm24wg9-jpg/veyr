extends Suite
## The five in their order, each called from the ring with the interact button.


func test_the_order() -> void:
	var m := await start()
	var k: Node = m.systems.boss_keeper
	for id: String in GameData.boss_order:
		same(k.next_boss(), id, "%s is next" % id)
		if id != "cookie":
			check(k.boss == null, "nobody stands there before %s is called" % id)
			same(Play.foes.filter(func(f: Node3D) -> bool: return f is Boss).size(), 0, "nor waits to be struck")
			var words := await use_at(m.world.ring)
			check(words.contains(GameData.bosses[id].name), "the ring offers %s (%s)" % [id, words])
			await frames(5)
		var b: Boss = k.boss
		check(b != null and b.boss_id == id, "%s has come" % id)
		if b == null:
			break
		m.hero.global_position = m.world.ring + Vector3(0, 0.1, -9)
		b.wake()
		b.recover(5.0)
		m.hero.hp = m.hero.max_hp()
		b.take_hit(5000.0, m.hero.global_position)
		await frames(5)
		check(Play.has_flag(GameData.bosses[id].flag), "%s is written down" % id)
		m.hero.global_position = m.world.spawn
		await frames(60 * 9 + 20)
	same(k.next_boss(), "", "and that is all of them")
	await use_at(m.world.ring)
	check(k.boss == null, "nobody is left to call")
	await stop(m)
