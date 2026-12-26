extends Suite
## The log says what a late frame was late with, in words that somebody without this machine can use.


func _listener() -> LateFrames:
	var l := LateFrames.new()
	l.listen(get_tree())
	await get_tree().process_frame # its handler comes before this test's
	await get_tree().process_frame
	l.take()
	return l


## What is said of the frame that `work` was done in.
func _said(l: LateFrames) -> String:
	await get_tree().process_frame
	return "\n".join(l.take())


func test_where_the_time_went() -> void:
	var l := await _listener()
	l.least = 40.0
	for i in 3:
		add_child(Timer.new())
	OS.delay_msec(70)
	var scripts := await _said(l)
	check("scripts 7" in scripts or "scripts 8" in scripts, "time in scripts is said to be there: " + scripts)
	check("3 nodes came, first Timer" in scripts, "and what came into the game: " + scripts)
	await get_tree().physics_frame
	OS.delay_msec(70)
	var physics := await _said(l)
	check("network 7" in physics or "network 8" in physics, "time in a physics step: " + physics)
	l._before_drawing()
	OS.delay_msec(70)
	l._after_drawing()
	var drawing := await _said(l)
	check("drawing 7" in drawing or "drawing 8" in drawing, "time in drawing: " + drawing)
	check(l.drawing >= 70.0 and l.scripts < 40.0, "which the meter does not call scripts, as the engine's own figure does")
	for n in get_children():
		if n is Timer:
			n.queue_free()


func test_a_game_on_time_says_nothing() -> void:
	var l := await _listener()
	l.least = 5000.0
	await frames(30)
	same(l.take().size(), 0, "no line without a late frame")


func test_the_ten_longest_in_their_order() -> void:
	var l := await _listener()
	l.least = 25.0
	for i in 14:
		OS.delay_msec(100 if i == 2 or i == 9 else 30 + i)
		await get_tree().process_frame
	var said := l.take()
	same(said.size(), LateFrames.MOST + 1, "ten lines and one before them, however bad the minute was")
	check(said[0].begins_with("14 late frames") or said[0].begins_with("15 late frames"), "which says how many there were: " + said[0])
	var at: Array[float] = []
	var long := 0
	for line in said.slice(1):
		at.append(line.get_slice(" ", 1).to_float())
		long += int(line.get_slice(": ", 1).get_slice(" ", 0).to_int() >= 100)
	var sorted := at.duplicate()
	sorted.sort()
	same(at, sorted, "in the order they came")
	same(long, 2, "with the two longest of all")
	same(l.take().size(), 0, "and once only")


func test_loading_has_its_own_line() -> void:
	var m := Node.new()
	var c := Curtain.before("Hearthfen", null, func() -> bool: return false)
	m.add_child(c)
	add_child(m)
	var l := await _listener()
	l.scene = m
	l.least = 25.0
	await get_tree().process_frame
	var longest := 0.0
	for i in 3:
		var t := Time.get_ticks_usec()
		OS.delay_msec(40) # or more, on a busy machine
		await get_tree().process_frame
		longest = maxf(longest, (Time.get_ticks_usec() - t) / 1000.0)
	var said := l.take()
	check(said.size() == 1 and said[0].begins_with("Behind the title picture: "), "nobody sees those frames, so they are told apart: " + "\n".join(said))
	near(said[0].get_slice("the longest ", 1).to_float(), longest, 5.0, "and the longest of them is as long as it was")
	c._lifting = true
	OS.delay_msec(40)
	await get_tree().process_frame
	check("1 late frame:" in "\n".join(l.take()), "but from the moment it lifts they count")
	m.queue_free()
	await frames(2)


func test_the_game_itself() -> void:
	var m := await start()
	var l := await _listener()
	l.scene = m
	l.least = 0.001 # every frame
	await tap(JOY_BUTTON_DPAD_UP, 2)
	var first := "\n".join(l.take())
	check("opened bag for the first time" in first, "the page that was opened: " + first)
	await tap(JOY_BUTTON_DPAD_UP, 2)
	l.take()
	await tap(JOY_BUTTON_DPAD_UP, 2)
	var again := "\n".join(l.take())
	check("opened bag" in again and not "first time" in again, "and that it was open before: " + again)
	m.saving = false
	m._since_save = 9.0
	await frames(2)
	l.take()
	m._since_save = 0.0
	await frames(2)
	check("saved" in "\n".join(l.take()), "a save is said")
	await stop(m)
