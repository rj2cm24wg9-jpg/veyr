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


func shot_bram_cut() -> void:
	await _catch("bram", 1, "cut0", 0.9, 4.0)


func shot_bram_leap() -> void:
	await _catch("bram", 2, "leap", 0.9, 9.0)


func shot_finlay_rush() -> void:
	await _catch("finlay", 1, "rush", 0.9, 7.0)


func shot_stevie_cut() -> void:
	await _catch("stevie", 2, "cut0", 0.9, 4.5)


func shot_grave_king_rite() -> void:
	await _catch("grave_king", 3, "cut0", 0.0, 6.0, false, func(b: Boss) -> void:
		b._rite()
		for i in 150:
			await get_tree().physics_frame)


func _boss(id: String, phase: int) -> Boss:
	var b: Boss = main.systems.boss_keeper.start(id, main.world.ring)
	b.phase = phase
	b._retune()
	return b


## Sets a move off in front of the hero and takes it `k` of the way through its warning.
func _catch(id: String, phase: int, move: String, k: float, far: float, blow := false, instead := Callable()) -> void:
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
	if instead.is_valid():
		await instead.call(b)
	else:
		b.use_move(move)
	await _until(b, k)
	if blow:
		while b.moment == "tell":
			await get_tree().physics_frame
	await take("%s_%s" % [id, move if move else str(b.moment)])


func _until(b: Boss, k: float) -> void:
	while b.moment == "tell" and 1.0 - b.t / b.dur < k:
		await get_tree().physics_frame


func shot_shift_below_sway() -> void:
	await _catch("shift_below", 1, "sway", 0.9, 5.0)


func shot_shift_below_cage() -> void:
	await _catch("shift_below", 2, "", 0.0, 7.0, false, func(b: Boss) -> void:
		b._hoist()
		for i in 62:
			await get_tree().physics_frame)


func shot_boe_nip() -> void:
	await _catch("boe", 1, "nip", 0.9, 4.0)


func shot_boe_dive() -> void:
	await _catch("boe", 3, "", 0.0, 8.0, false, func(b: Boss) -> void:
		b.lift = 3.6
		b.use_move("dive")
		await _until(b, 0.8))


func shot_keeper_of_tolls_weigh() -> void:
	await _catch("keeper_of_tolls", 2, "", 0.0, 7.0, false, func(b: Boss) -> void:
		b._weigh()
		for i in 70:
			await get_tree().physics_frame)


func shot_keeper_of_tolls_sweep() -> void:
	await _catch("keeper_of_tolls", 1, "sweep", 0.9, 5.0)
