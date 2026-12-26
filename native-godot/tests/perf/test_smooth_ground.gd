extends "res://tests/perf/smooth.gd"
## Walking over new land without a late frame, also while the worker threads have other things to do.

const RIDE := 14.0 ## metres a second


func _land() -> TerrainStream:
	var w := TerrainStream.new()
	w.governed = false
	w.focus = Node3D.new()
	add_child(w.focus)
	w.focus.position = Vector3(-200, 0, -60) # inside the land all the way (WildsShape.BOUNDS)
	add_child(w)
	for i in 400:
		if w.is_settled:
			break
		OS.delay_msec(4)
		await get_tree().process_frame
	check(w.is_settled, "the land is laid")
	return w


## The longest step on the clock, in milliseconds, of a ride of so many seconds. There is ground under the rider throughout.
func _ride(w: TerrainStream, seconds: float) -> float:
	var worst := 0.0
	var holes := 0
	for i in int(seconds * 60.0):
		w.focus.position.x += RIDE / 60.0
		OS.delay_msec(8)
		var t := Time.get_ticks_usec()
		w.make_solid(w.focus.position)
		worst = maxf(worst, (Time.get_ticks_usec() - t) / 1000.0)
		var at := Vector2i((Vector2(w.focus.position.x, w.focus.position.z) / TerrainLod.LEAF).floor()) * TerrainLod.LEAF
		if not w.solid.has(Vector3i(at.x, at.y, TerrainLod.LEAF)):
			holes += 1
		await get_tree().physics_frame
	same(holes, 0, "there is ground under the rider at every step")
	return worst


func test_a_ride_does_not_wait_for_busy_threads() -> void:
	var w := await _land()
	var quiet := await _ride(w, 3.0)
	var before := w.made_on_the_spot
	var tasks := _keep_busy(4.0)
	var busy := await _ride(w, 4.0)
	check(w.made_on_the_spot > before, "the threads were too busy, so the ground was made on the spot: %d squares" % (w.made_on_the_spot - before))
	# in line behind the others it would be 400 and more
	check(busy < 150.0, "the longest step of the ride was %.1f ms, and %.1f ms with idle threads" % [busy, quiet])
	_let_go(tasks)
	for i in 100:
		if w._passed.is_empty():
			break
		OS.delay_msec(4)
		await get_tree().physics_frame
	check(w._passed.is_empty(), "and every task that was not waited for is handed back")
	w.focus.queue_free()
	w.queue_free()
