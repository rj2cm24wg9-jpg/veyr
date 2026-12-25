extends Suite
## The fighter every foe and boss is built on: health, reeling, the shown blow, falling.


func _dummy(at: Vector3) -> Foe:
	var f := Foe.make("goblin", at, Game.hero)
	add_child(f)
	return f


func test_blow_is_shown_then_lands() -> void:
	var m := await start()
	m.hero.global_position = Vector3(0, 0.1, -30)
	var f := _dummy(Vector3(0, 0.1, -25))
	var told := 0
	for i in 300:
		await get_tree().physics_frame
		if f.state == Foe.TELL:
			told += 1
		if m.hero.hp < 100.0:
			break
	check(m.hero.hp < 100.0, "it lands")
	check(told >= 24, "after at least 0.4 s of warning (%d frames)" % told)
	f.queue_free()
	await stop(m)


func test_struck_reels_and_falls() -> void:
	var m := await start()
	var struck: Array = []
	var fell: Array = []
	var on_struck := func(foe: Node3D, n: int, how: String, _at: Vector3) -> void: struck.append([foe, n, how])
	var on_fell := func(foe: Node3D) -> void: fell.append(foe)
	Events.foe_struck.connect(on_struck)
	Events.foe_fell.connect(on_fell)
	var f := _dummy(Vector3(0, 0.1, -25))
	f.take_hit(5.0, Vector3(0, 0, -30))
	same(f.hp, f.max_hp - 5.0, "a light blow costs what it costs")
	same(f.state, Foe.CHASE, "and wakes it")
	f.take_hit(5.0, Vector3(0, 0, -30), "heavy")
	same(f.state, Foe.STAGGER, "a heavy one puts it off its feet")
	await frames(50)
	check(f.state != Foe.STAGGER, "for a moment")
	f.take_hit(500.0, Vector3(0, 0, -30))
	check(not f.alive() and not Game.foes.has(f), "it falls, and is no longer fought")
	same([struck.size(), fell], [3, [f]], "and says so")
	Events.foe_struck.disconnect(on_struck)
	Events.foe_fell.disconnect(on_fell)
	await stop(m)
