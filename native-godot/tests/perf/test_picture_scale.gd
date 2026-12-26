extends Suite
## The picture follows what the console can draw, also where the graphics card does not say how long it needs (Compatibility).


func _seconds(n: float, frame: float, scripts := 3.0) -> void:
	var p: Dictionary = Settings.PRESETS.performance
	Perf._frame = frame
	Perf._scripts = scripts
	Perf._physics = 0.0
	for i in int(n * 10.0):
		Perf._feel(0.1, 1000.0 / float(p.fps), p)


func test_a_card_that_says_nothing() -> void:
	var was := Perf.scale_now
	var low: float = Settings.PRESETS.performance.low
	Perf._try_up = Perf.TRY_UP
	Perf.set_picture(1.0)
	_seconds(10.0, 16.7)
	near(Perf.scale_now, 1.0, 0.001, "sixty pictures a second: it stays whole")
	_seconds(10.0, 33.3, 15.0)
	near(Perf.scale_now, 1.0, 0.001, "late because of scripts: a smaller picture would not help")
	_seconds(1.5, 33.3)
	near(Perf.scale_now, 0.9, 0.001, "late because of the drawing: one step smaller")
	_seconds(20.0, 33.3)
	near(Perf.scale_now, low, 0.001, "and no smaller than the preset allows")
	near(get_tree().root.scaling_3d_scale, low, 0.001, "which the picture itself follows")
	_seconds(60.0, 16.7)
	near(Perf.scale_now, low, 0.001, "it does not swing back at once")
	_seconds(600.0, 16.7)
	check(Perf.scale_now > low, "but tries a larger one after long good going: %.1f" % Perf.scale_now)
	Perf._try_up = Perf.TRY_UP
	Perf.set_picture(was)
