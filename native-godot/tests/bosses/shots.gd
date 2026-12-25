extends Pictures
## Every boss and the warnings it gives, as a player sees them.


func shot_cookie_peck() -> void:
	await _catch("cookie", 1, "peck", 0.75, 5.0)


func shot_cookie_spin() -> void:
	await _catch("cookie", 2, "spin", 0.7, 5.5)


func shot_cookie_beam() -> void:
	await _catch("cookie", 2, "beam", 0.8, 8.5)


func shot_cookie_box() -> void:
	var b := _boss("cookie", 3)
	hero.global_position = main.world.ring + Vector3(0, 0.1, -8)
	hero.face(Vector3.BACK)
	b.wake()
	b.foe_now = hero
	b._on_phase(3)
	b.call_up(2, 5.0)
	for i in 110:
		await get_tree().physics_frame
	b.drop_on(b.ground_at(hero.global_position + Vector3(1, 0, 3)), 1.7, 1.15, 1.0, "block", true)
	b.use_move("slam")
	await _until(b, 0.8)
	await take("cookie_box")


func _boss(id: String, phase: int) -> Boss:
	var b: Boss = main.systems.boss_keeper.start(id, main.world.ring)
	b.phase = phase
	b._retune()
	return b


## Sets a move off in front of the hero and takes it `k` of the way through its warning.
func _catch(id: String, phase: int, move: String, k: float, far: float, blow := false) -> void:
	hero.hp = hero.max_hp()
	hero.global_position = main.world.ring + Vector3(0, 0.1, -far)
	hero.face(Vector3.BACK)
	var b := _boss(id, phase)
	await get_tree().physics_frame
	b.wake()
	b.foe_now = hero
	b.recover(0.0)
	for i in 100: # the coat and the like have to come open first
		b.pause = 9.0
		b.near = 99.0
		await get_tree().physics_frame
	b.use_move(move)
	await _until(b, k)
	if blow:
		while b.moment == "tell":
			await get_tree().physics_frame
	await take("%s_%s" % [id, move])


func _until(b: Boss, k: float) -> void:
	while b.moment == "tell" and 1.0 - b.t / b.dur < k:
		await get_tree().physics_frame
