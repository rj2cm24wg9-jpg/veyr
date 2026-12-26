extends Suite
## An Xbox One draws with the Compatibility renderer, whose card does not say how long it needs: the picture follows the frames.

var perf: Node


func _with(ms: float, seconds: float, scripts := 1.0) -> void:
	perf._scripts = scripts
	for i in int(seconds * 1000.0 / ms):
		perf._hold_by_frames(ms)


func _fresh() -> void:
	perf = load("res://scripts/core/perf.gd").new()
	Perf.add_child(perf)
	perf.set_process(false)
	perf.set_picture(1.0)


func _done() -> void:
	perf.free()
	Perf.set_picture(Settings.preset().high)


func test_late_frames_make_the_picture_smaller_down_to_the_preset() -> void:
	_fresh()
	_with(33.3, 2.5)
	check(perf.scale_now < 0.95, "late frames make it smaller")
	_with(33.3, 20.0)
	near(perf.scale_now, float(Settings.preset().low), 0.001, "no smaller than the preset allows")
	_done()


func test_steady_frames_and_one_hitch_change_nothing() -> void:
	_fresh()
	_with(16.7, 10.0)
	perf._hold_by_frames(900.0)
	_with(16.7, 10.0)
	near(perf.scale_now, 1.0, 0.001, "still the whole picture")
	_done()


func test_late_scripts_are_not_the_pictures_fault() -> void:
	_fresh()
	_with(33.3, 10.0, 25.0)
	near(perf.scale_now, 1.0, 0.001, "a smaller picture would not help")
	_done()


func test_a_larger_picture_is_tried_and_waits_longer_after_a_failure() -> void:
	_fresh()
	_with(33.3, 1.4)
	var small: float = perf.scale_now
	check(small < 0.95, "smaller first")
	_with(16.7, 62.0)
	check(perf.scale_now > small + 0.05, "tried larger after a steady minute")
	_with(33.3, 1.4)
	near(perf.scale_now, small, 0.001, "too much, so back")
	_with(16.7, 90.0)
	near(perf.scale_now, small, 0.001, "and not again after one minute")
	_done()
