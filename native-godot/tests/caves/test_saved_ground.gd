extends Suite
## Where a saved journey stands when the land has another shape than it had then: package 3 levels the ground round Bram's
## grove, and whoever had saved there was shut in it for good.

const GRASS := Vector2(-40, -100) ## open ground, nothing dug
const PIT := Vector2(-152, 20)


func _settled(m: Main) -> void:
	for i in 900:
		await frames(1)
		if m.world.site.land.ready_at(m.player.global_position) and m.world.wilds.is_settled:
			return
		if i > 240 and not m.player.is_physics_processing():
			return


func _height(m: Main, at: Vector2) -> float:
	return m.world.site.land.land.height(at.x, at.y)


## The journey as it lies on the disk, with the hero `up` metres over the ground at a place.
func _moved(m: Main, at: Vector2, up: float) -> void:
	m.set_down(Vector3(at.x, _height(m, at) + 0.1, at.y), m.player.yaw)
	same(m.save(), OK, "saved")
	var file := Game.path(0)
	var d: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(file))
	d[Main.KEEPER].pos[1] = _height(m, at) + up
	var f := FileAccess.open(file, FileAccess.WRITE)
	f.store_string(JSON.stringify(d))


func test_nobody_is_left_inside_the_ground() -> void:
	Main.saving = true
	Game.keeps = true
	var m := await start()
	Game.keeps = true
	for under: float in [0.3, 0.55, 0.8, 3.0]:
		_moved(m, GRASS, -under)
		await stop(m)
		m = await start()
		await _settled(m)
		await frames(60)
		near(m.player.global_position.y, _height(m, GRASS), 0.25, "%.2f m under the grass: on it" % under)
		check(m.player.is_on_floor(), "and standing")
		var from: Vector3 = m.player.global_position
		axis(JOY_AXIS_LEFT_Y, -1.0)
		await frames(60)
		axis(JOY_AXIS_LEFT_Y, 0.0)
		check(from.distance_to(m.player.global_position) > 1.0, "and free to go")
	Main.saving = false
	await stop(m)


func test_who_stood_in_their_own_pit_still_does() -> void:
	Main.saving = true
	Game.keeps = true
	var m := await start()
	Game.keeps = true
	m.set_down(Vector3(PIT.x, _height(m, PIT) + 0.1, PIT.y), m.player.yaw)
	await _settled(m)
	for i in 5:
		m.world.site.dig_at(Vector3(PIT.x, _height(m, PIT) - i * 0.6, PIT.y), 1.0, 9)
	for i in 900: # the hole has to be drawn before anybody falls into it
		await frames(1)
		if m.player.global_position.y < _height(m, PIT) - 1.0 and m.player.is_on_floor():
			break
	await frames(60)
	var deep: float = m.player.global_position.y
	check(deep < _height(m, PIT) - 1.0, "the hero is down in the pit")
	same(m.save(), OK, "saved")
	await stop(m)
	m = await start()
	await _settled(m)
	await frames(60)
	near(m.player.global_position.y, deep, 0.25, "and is there again the next time")
	Main.saving = false
	await stop(m)


func test_who_was_in_a_cave_still_is() -> void:
	Main.saving = true
	Game.keeps = true
	var m := await start()
	Game.keeps = true
	var field: LandField = m.world.site.land.of_land()
	field.break_wall("cave_mosshollow")
	var mouth: Transform3D = field.rock().net.live.filter(func(l: CaveNet.Live) -> bool: return l.id == "cave_mosshollow")[0].mouth.frame()
	var inside := Vector3.INF
	for i in 40: # in from the mouth until there is ground overhead
		for way: float in [1.0, -1.0]:
			var at := mouth * Vector3(0, 1.0, way * i)
			at.y = field.floor_at(at)
			if is_finite(at.y) and at.y < m.world.site.land.land.height(at.x, at.z) - 3.0 and not field.solid_at(at + Vector3.UP):
				inside = at + Vector3.UP * 0.1
				break
		if inside.is_finite():
			break
	check(inside.is_finite(), "there is a floor in the cave")
	m.set_down(inside, m.player.yaw)
	await _settled(m)
	await frames(60)
	var stood: Vector3 = m.player.global_position
	same(m.save(), OK, "saved")
	await stop(m)
	m = await start()
	near(m.player.global_position.distance_to(stood), 0.0, 0.3, "the cave is open, so nobody is moved")
	await _settled(m)
	await frames(60)
	near(m.player.global_position.distance_to(stood), 0.0, 0.5, "and it holds")
	Main.saving = false
	await stop(m)
