extends Pictures
## The common foes, a family at a time, in the wood's light; then a pack closing in, and an archer's mark on the ground.


func _line(kinds: Array, state := Foe.IDLE) -> Array[Mob]:
	main.systems.spawner.clear()
	Tick.drop(main.systems.spawner)
	var out: Array[Mob] = []
	for i in kinds.size():
		var at := Vector3(-6.5 + i * 13.0 / maxf(1.0, kinds.size() - 1), 0.05, -31 + (i % 2) * 1.4)
		var m := Mob.of(kinds[i])
		m.position = at
		main.add_child(m)
		m.stand_up(at)
		m.yaw = PI + 0.5
		Tick.drop(m)
		if state == Foe.TELL:
			m.begin(m.attacks[0])
			m._clock = float(m.attack.tell) * 0.8
		out.append(m)
	return out


func _show(name_: String, kinds: Array, state := Foe.IDLE) -> void:
	hero.home = Vector3(0, 0.1, -40)
	var all := _line(kinds, state)
	hero.visible = false
	await stand(Vector3(0, 0.1, -60), Vector3.BACK, 4)
	var eye := Camera3D.new()
	main.add_child(eye)
	eye.fov = 50
	eye.look_at_from_position(Vector3(0, 2.1, -41.5), Vector3(0, 0.9, -31))
	eye.make_current()
	await frames(6)
	await take(name_)
	eye.free()
	hero.visible = true
	hero.camera.make_current()
	for m in all:
		m.queue_free()
	await frames(2)


func shot_1_folk() -> void:
	await _show("1_folk", ["goblin", "redcap", "soldier", "bandit", "deserter", "warlord", "witch"])


func shot_2_armed() -> void:
	await _show("2_armed", ["black_guard", "keep_knight", "undead_knight", "standard_bearer", "necromancer", "kennelmaster", "grave_confessor"])


func shot_3_dead() -> void:
	await _show("3_dead", ["skeleton", "crypt_dead", "skel_archer", "zombie", "drowned", "ghost", "wraith"])


func shot_4_beasts() -> void:
	await _show("4_beasts", ["wolf", "deer", "rabbit", "boar", "bear", "warg", "hound", "horse"])


func shot_5_crawlers() -> void:
	await _show("5_crawlers", ["spider", "spiderling", "broodmother", "bat", "ooze", "oozeling", "croc", "mouse"])


func shot_6_tells() -> void:
	await _show("6_tells", ["goblin", "redcap", "wolf", "bandit", "bear"], Foe.TELL)


func shot_7_fight() -> void:
	main.systems.spawner.clear()
	await stand(Vector3(0, 0.1, -40), Vector3.BACK, 2)
	var all: Array[Mob] = []
	for i in 5:
		var m := Mob.of("wolf" if i < 3 else "goblin")
		m.position = Vector3(-4 + i * 2, 0.05, -33)
		main.add_child(m)
		m.stand_up(m.position)
		all.append(m)
	for i in 240:
		hero.hp = 100
		await get_tree().physics_frame
		if i > 60 and all.any(func(m: Mob) -> bool: return m.state == Foe.TELL and m._clock > 0.3):
			break
	await take("7_fight")


## The land as the spawner fills it: a deer at graze, its carcass with the button's words, and the warg by night.
func shot_8_deer() -> void:
	main.systems.spawner.settle()
	Tick.drop(main.systems.spawner)
	Tick.add(main.systems.spawner, 4.0)
	hero.global_position = Vector3(60, 0.1, 40)
	await frames(40)
	var d: Mob
	for s: Variant in main.systems.spawner.stands:
		if s.kind == "deer" and s.mob:
			d = s.mob
	if d == null:
		return
	var at := d.global_position
	await stand(at + Vector3(0, 0.1, -9), Vector3.BACK, 4)
	await take("8_deer")
	d.take_hit(500, hero.global_position)
	await stand(d.global_position + Vector3(0.6, 0.1, -1.7), Vector3.BACK, 50)
	await take("8_deer_dressed")


func shot_9_night() -> void:
	main.systems.spawner.settle()
	Tick.drop(main.systems.spawner)
	Tick.add(main.systems.spawner, 4.0)
	Game.hour = 22.5
	await stand(Vector3(0, 0.1, 30), Vector3.BACK, 60)
	for s: Variant in main.systems.spawner.stands:
		if s.night and s.mob:
			var at: Vector3 = s.mob.global_position
			await stand(at + Vector3(0, 0.1, -8), Vector3.BACK, 30)
			break
	hero.hp = 100
	await take("9_night")
