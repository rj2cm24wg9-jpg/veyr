extends "res://tests/perf/smooth.gd"
## Digging, and laying a friend's rock over ours, without a late frame: the shapes are worked out on worker threads. What
## one chunk costs this very machine, shaped the plain way, is the measure: so the limits mean the same on a fast one and a
## slow one, and do not move with the game's own mesher.

const HILL := Vector3(16, 9, 16) ## the middle of the hill, in the site's own metres


func _site() -> DigSite:
	var s := DigSite.new()
	add_child(s)
	await frames(2)
	return s


## Milliseconds of work to shape one full chunk the plain way, here and now: the least of a few, each after a pause as
## between two steps, for a processor that has just slept works more slowly.
func _one_chunk(s: DigSite) -> float:
	var best := INF
	for i in 5:
		OS.delay_msec(16)
		var t := _worked()
		Plain.build(s.field, Vector3i(1, 1, 1) * DigSite.CHUNK, DigSite.CHUNK)
		best = minf(best, _worked() - t)
	return best


## Milliseconds of work in a step in which nothing happens, after the same pause: the middle one of eleven.
func _empty_step() -> float:
	var all: Array[float] = []
	for i in 11:
		OS.delay_msec(16)
		var t := _worked()
		await get_tree().physics_frame
		all.append(_worked() - t)
	all.sort()
	return all[5]


## Runs until nothing is left to draw. The costliest step of it, in milliseconds of the main thread's work. `paced`: no
## faster than in play, for worker threads keep the clock's time and not the test's.
func _settled(s: DigSite, most := 600, paced := false) -> float:
	var worst := 0.0
	await get_tree().physics_frame
	for i in most:
		if not s.busy():
			return worst
		if paced:
			OS.delay_msec(16)
		var t := _worked()
		await get_tree().physics_frame
		worst = maxf(worst, _worked() - t)
	check(not s.busy(), "the rock is drawn within %d steps" % most)
	return worst


## Every chunk's picture and collider, against the rock itself.
func _all_true(s: DigSite, when: String) -> void:
	var wrong: Array[Vector3i] = []
	var drawn := 0
	for y in 3:
		for z in 4:
			for x in 4:
				var c := Vector3i(x, y, z)
				var m := DigMesher.build(s.field, c * DigSite.CHUNK, DigSite.CHUNK)
				var body: Node = s.get_node_or_null("Chunk_%d_%d_%d" % [x, y, z])
				var mesh: Mesh = body.get_node("View").mesh if body else null
				var solid: ConcavePolygonShape3D = body.get_node("Shape").shape if body else null
				if m.indices.is_empty():
					if mesh or solid:
						wrong.append(c)
					continue
				drawn += 1
				var faces := PackedVector3Array()
				for i: int in m.indices:
					faces.append(m.vertices[i])
				if mesh == null or solid == null or not _alike(mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX], m.vertices) or not _alike(solid.get_faces(), faces):
					wrong.append(c)
	check(drawn > 15 and wrong.is_empty(), "%s, every picture and collider is the rock as it is (%d chunks, wrong: %s)" % [when, drawn, wrong])


## To a millimetre: the engine rounds a little when it is asked for a mesh's faces.
static func _alike(a: PackedVector3Array, b: PackedVector3Array) -> bool:
	if a.size() != b.size():
		return false
	for i in a.size():
		if a[i].distance_squared_to(b[i]) > 1e-6:
			return false
	return true


func _dug_field(swings: int) -> Dictionary:
	var f := DigField.new()
	for i in swings:
		f.dig(HILL + Vector3(sin(i * 12.9898) * 9.0, 2.5 * sin(i * 1.7), cos(i * 78.233) * 9.0), 1.2, 9)
	return f.to_data()


func test_a_swing_costs_the_main_thread_no_shape() -> void:
	var s := await _site()
	var one := _one_chunk(s)
	var empty := await _empty_step()
	_all_true(s, "at the start")
	# where eight chunks meet, the worst place there is
	var corner := Vector3(8, 8, 8)
	var worst := INF
	for go in 2: # the better of two goes: what a step costs it costs in both, and other programs run beside this one
		var costliest := 0.0
		for i in 2:
			check(s.dig_at(s.to_global(corner + Vector3(0.6 * go + 0.3 * i, 0, 0)), 1.2, 9).changed, "swing %d takes something away" % (2 * go + i))
			costliest = maxf(costliest, await _settled(s, 40, true))
		worst = minf(worst, costliest - empty)
	# unless this very machine had no thread to spare for eight steps; then one step pays for one
	check(worst < one * (0.6 if s.helped == 0 else 1.6), "no step pays for a shape: the costliest %.2f ms, one chunk is %.2f ms, %d shaped by us" % [worst, one, s.helped])
	_all_true(s, "after four swings")
	print("     costliest step %.2f ms, one chunk is %.2f ms" % [worst, one])
	s.queue_free()


func test_the_hole_is_there_in_time() -> void:
	var s := await _site()
	var others := _keep_busy()
	s.dig_at(s.to_global(Vector3(8, 8, 8)), 1.2, 9)
	# nobody has a thread to spare for it: each of the eight has a step to itself, and the colliders come after them
	await _settled(s, DigSite.LATE + DigSite.BATCH + DigSite.BATCH + 1)
	_all_true(s, "a moment after the swing")
	s.queue_free()
	await frames(2)
	_let_go(others)


## A thread that gets on, if slowly, is left to it for a while: shaping a chunk ourselves is what makes a frame late.
func test_a_slow_thread_is_given_time() -> void:
	var s := await _site()
	var others := _keep_busy()
	s.set_physics_process(false)
	s.dig_at(s.to_global(Vector3(8, 8, 8)), 1.2, 9)
	await frames(1)
	check(s._jobs.size() == DigSite.BATCH, "a swing where eight chunks meet is work for eight (%d)" % s._jobs.size())
	var first := 0
	for step in range(1, 100):
		if step % 5 == 0: # we are the slow thread: one chunk every five steps
			for j in s._jobs:
				if not j.done():
					j.run()
					break
		s._follow()
		if s.helped:
			first = step
			break
	same(first, DigSite.OVERDUE, "the main thread takes a chunk in step")
	s.set_physics_process(true)
	_let_go(others)
	await _settled(s, 600, true)
	_all_true(s, "in the end")
	s.queue_free()


## While everything else loads, no thread is free for the rock. The game goes on all the same.
func test_a_busy_machine_is_not_waited_for() -> void:
	var s := await _site()
	var one := _one_chunk(s)
	var theirs := _dug_field(120)
	var others := _keep_busy()
	var stood := 0
	for what: String in ["a swing", "a friend's hill"]:
		if what == "a swing":
			s.dig_at(s.to_global(Vector3(8, 8, 8)), 1.2, 9)
		else:
			s.load_data(theirs, s.to_global(Vector3(-40, 9, 16)))
		var longest := 0
		for i in 14:
			OS.delay_msec(16)
			var t := Time.get_ticks_usec()
			await get_tree().physics_frame
			longest = maxi(longest, Time.get_ticks_usec() - t)
		stood = maxi(stood, longest)
		# the others take more than a second; one step may at most shape one chunk
		check(longest < 200000, "%s: no step waits for a thread (the longest %.0f ms, one chunk is %.1f ms)" % [what, longest / 1000.0, one])
	check(s.helped > 0, "the main thread shapes a chunk a step itself meanwhile (%d)" % s.helped)
	_let_go(others)
	await _settled(s, 600, true)
	_all_true(s, "when the threads are free again")
	print("     with every thread taken, the longest step was %.1f ms" % (stood / 1000.0))
	s.queue_free()


func test_another_hill_is_laid_without_a_stop() -> void:
	var s := await _site()
	var one := _one_chunk(s)
	var empty := await _empty_step()
	var theirs := _dug_field(120)
	var laid := INF
	var worst := INF
	for go in 3: # the best of three, as above
		var t := _worked()
		check(s.load_data(theirs, s.to_global(Vector3(-40, 9, 16))), "a friend's rock can be read, by somebody far from the hill")
		laid = minf(laid, _worked() - t)
		check(s.busy(), "and is drawn while the game goes on")
		worst = minf(worst, await _settled(s, 600, true) - empty)
	check(laid < one * 3.0, "reading it stops nobody: %.1f ms, one chunk is %.1f ms" % [laid, one])
	check(worst < one * (0.5 if s.helped == 0 else 1.5), "nor does drawing it: the costliest step %.2f ms, %d shaped by us" % [worst, s.helped])
	_all_true(s, "once it is laid")
	print("     read in %.1f ms, costliest step %.2f ms, one chunk is %.2f ms" % [laid, worst, one])
	s.queue_free()


func test_the_rock_under_our_feet_comes_first() -> void:
	var s := await _site()
	# a shaft from the top down into our own hill, and somebody at the bottom of it
	for i in 14:
		s.dig_at(s.to_global(HILL + Vector3(0, 7.0 - 0.5 * i, 0)), 1.2, 9)
	await _settled(s)
	var ours := s.field.to_data()
	var ray := func() -> float:
		var q := PhysicsRayQueryParameters3D.create(s.to_global(HILL + Vector3(0, 2.0, 0)), s.to_global(HILL + Vector3(0, -8, 0)), 2)
		var hit := s.get_world_3d().direct_space_state.intersect_ray(q)
		return s.to_local(hit.position).y if hit else NAN
	var floor_y: float = ray.call()
	check(not is_nan(floor_y), "the shaft has a floor (%.2f)" % floor_y)
	s.load_data({}, s.to_global(Vector3(-40, 9, 16)))
	await _settled(s)
	check(is_nan(ray.call()), "a friend's hill has no shaft there")
	# home again, to where we stood
	s.load_data(ours, s.to_global(Vector3(HILL.x, floor_y, HILL.z)))
	check(s.busy(), "the rest of the hill still has to be drawn")
	await frames(1)
	near(ray.call(), floor_y, 0.01, "but the floor under us is there")
	await _settled(s)
	near(ray.call(), floor_y, 0.01, "and stays")
	_all_true(s, "at home")
	s.queue_free()


## Swings of ours and of a friend come while a hill is being laid, and another hill comes before the first is done.
## Counted in steps of the game, with no thread free: what is under the pick may not stand in line behind its surroundings.
func test_the_ground_one_digs_in_gives_way_first() -> void:
	var s := await _site()
	var feet := HILL + Vector3(0.6, 0.0, 0.6) # beside the edge where four stacks of chunks meet
	var ray := func() -> float:
		var q := PhysicsRayQueryParameters3D.create(s.to_global(feet + Vector3(0, 12, 0)), s.to_global(feet - Vector3(0, 9, 0)), 2)
		var hit := s.get_world_3d().direct_space_state.intersect_ray(q)
		return hit.position.y if hit else -INF
	await get_tree().physics_frame
	var top: float = ray.call()
	check(is_finite(top), "there is ground (%.2f)" % top)
	var tasks := _keep_busy()
	for i in 5:
		s.dig_at(Vector3(s.to_global(feet).x, top - 0.1, s.to_global(feet).z), 1.0, 9)
	await get_tree().physics_frame
	var together := s._jobs.size()
	check(s._struck.is_empty() and together > 1, "five swings of one moment are one piece of work, of %d chunks" % together)
	var steps := 1
	while ray.call() > top - 0.6 and steps < 200:
		await get_tree().physics_frame
		steps += 1
	check(steps <= DigSite.LATE + together + 3, "the ground is gone after %d steps, before the rest of %d chunks" % [steps, together])
	_let_go(tasks)
	await _settled(s, 600, true)
	_all_true(s, "after that")
	s.queue_free()


func test_nothing_is_lost_in_a_hurry() -> void:
	var s := await _site()
	var far := s.to_global(Vector3(-40, 9, 16))
	s.load_data(_dug_field(60), far)
	for i in 30:
		s.dig_at(s.to_global(HILL + Vector3(6.0 * sin(i), 3.0, 6.0 * cos(i))), 1.2, 9)
		s.dig_for_friend(s.to_global(HILL + Vector3(7.0 * cos(i), 1.0, 7.0 * sin(i))), 1.2, 9)
		await frames(1 + i % 3)
		if i == 11:
			s.load_data(_dug_field(30), s.to_global(HILL))
		if i == 17:
			s.load_data(_dug_field(20))
			check(not s.busy(), "with nobody named, all of it is there at once")
			_all_true(s, "at once")
	await _settled(s)
	_all_true(s, "when all is quiet")
	s.queue_free()
	await frames(2)


## The hill before anybody dug is made once: laying another one over it starts from the same rock.
func test_the_first_rock_is_kept() -> void:
	var f := DigField.new()
	var whole := f.density.duplicate()
	var t := Time.get_ticks_usec()
	DigField.new()
	var made := Time.get_ticks_usec() - t
	for i in 20:
		f.dig(HILL + Vector3(i * 0.3, 0, 0), 1.2, 9)
	check(f.density != whole and not f.edits.is_empty(), "it is dug")
	var still := f.still()
	var then := f.density.duplicate()
	f.dig(HILL + Vector3(-3, 0, 0), 1.2, 9)
	check(still.density == then and f.density != then, "a still copy stays as it was while digging goes on")
	t = Time.get_ticks_usec()
	f.from_data({})
	var again := Time.get_ticks_usec() - t
	check(f.density == whole and f.edits.is_empty() and f.spare.is_empty(), "and whole again")
	check(again * 10 < made, "without being made anew (%d and %d us)" % [again, made])
