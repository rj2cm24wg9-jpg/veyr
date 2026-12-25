extends Suite
## The presets, the resolution that follows the load, and the sums behind the frame report.

const Gfx := preload("res://scripts/gfx/gfx.gd")
const FrameReport := preload("res://scripts/gfx/frame_report.gd")


func test_the_resolution_follows_the_load() -> void:
	same(Gfx.next_scale(0.85, 0.8, 0.0, 0.6, 0.85), 0.85, "a chip that keeps up is left alone")
	var down := Gfx.next_scale(0.85, 1.2, 0.0, 0.6, 0.85)
	near(down, 0.7, 0.001, "one that falls behind draws less at once")
	check(1.2 * pow(down / 0.85, 2.0) < 0.92, "and enough less to keep up")
	same(Gfx.next_scale(0.6, 3.0, 0.0, 0.6, 0.85), 0.6, "never under the preset's least")
	same(Gfx.next_scale(0.7, 0.4, 2.0, 0.6, 0.85), 0.7, "it waits before drawing more")
	near(Gfx.next_scale(0.7, 0.4, 6.0, 0.6, 0.85), 0.75, 0.001, "then goes up one step")
	same(Gfx.next_scale(0.85, 0.2, 60.0, 0.6, 0.85), 0.85, "never over the preset's most")


## Whatever the scene costs, it settles: no scale that is changed back and forth for ever.
func test_the_resolution_settles() -> void:
	for cost: float in [6.0, 12.0, 17.0, 22.0, 30.0, 45.0]:
		var s := 0.85
		var easy := 0.0
		var changes := 0
		for i in 240:
			var load := cost * s * s / 16.67
			easy = easy + 0.5 if load < 0.7 else 0.0
			var n := Gfx.next_scale(s, load, easy, 0.6, 0.85)
			if n != s:
				easy = 0.0
				if i > 60:
					changes += 1
			s = n
		same(changes, 0, "%.0f ms at full size settles at %.2f" % [cost, s])


func test_presets_in_the_game() -> void:
	var m := await start()
	var g: Node = m.systems.gfx
	for p: String in ["performance", "balanced", "quality"]:
		Settings.put("graphics", p)
		await frames(2)
		var want: Dictionary = Gfx.PRESETS[p]
		same([get_viewport().msaa_3d, get_viewport().mesh_lod_threshold], [want.msaa, want.lod], p)
		near(g.scale, want.most, 0.001, p + " starts at its best picture")
		same(get_viewport().find_world_3d().environment.ssao_enabled, want.ssao, p + " reaches the zone's own sky")
	Settings.put("frame_rate", 30)
	near(g.budget(), 33.33, 0.01, "30 gives each frame twice the time")
	Settings.put("brightness", 120)
	near(get_viewport().find_world_3d().environment.adjustment_brightness, 1.2, 0.001, "brightness")
	await stop(m)


func test_frame_sums() -> void:
	var t := FrameReport.Tally.new()
	for i in 594:
		t.add(16.0)
	for i in 5:
		t.add(30.0)
	t.add(80.0)
	var s := t.sum(16.67)
	near(s.average, 16.223, 0.01, "average")
	same([s.late, s.long, s.frames], [6, 1, 600], "late, over 50 ms, all")
	near(s.worst, 80.0, 0.01, "longest")
	near(s.slow, (80.0 + 5 * 30.0) / 6.0, 0.01, "slowest hundredth")
	near(s.fps, 61.64, 0.05, "frames a second")


func test_the_report_is_written() -> void:
	var m := await start()
	var r: Node = m.systems.frame_report
	await frames(10)
	r.end_minute()
	await frames(20)
	check(FileAccess.get_file_as_string(FrameReport.FILE).contains("slowest hundredth"), "a minute stands in the file")
	check(not r.visible, "and nothing on the screen")
	Settings.put("frame_times", true)
	await frames(40)
	check(r.visible and r._words.text.contains("draw calls"), "until it is asked for")
	await stop(m)
