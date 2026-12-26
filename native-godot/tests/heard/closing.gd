extends Node
## Closing the game while sounds play. The engine lets go of a stopped sound when the mixer next goes round, and reports what
## it still held at the end as an error, for which tests/run.sh fails a run. With no screen the mixer goes round every 93 ms
## only: this closes just after it has been, when the wait is longest.

var _heard := 0
var _closed := 0


func _ready() -> void:
	for cue: StringName in [&"swing_light", &"hurt", &"craft", &"thud", &"bell_660", &"pickup"]:
		Sound.play(cue, Sound.ear() + Vector3(1, 0, 0))
	for i in 4:
		await get_tree().process_frame
	_heard = Sound.pool.busy()
	Sound.tree_exited.connect(_result)
	get_tree().quit()


## The running scene leaves first, the sound after it.
func _exit_tree() -> void:
	while AudioServer.get_time_since_last_mix() > 0.004:
		OS.delay_msec(1)
	_closed = Time.get_ticks_usec()


func _result() -> void:
	var failed := int(_heard < 4) + int(AudioServer.get_time_since_last_mix() * 1000000.0 > Time.get_ticks_usec() - _closed)
	print("RESULT %s: 2 checks, %d failed" % ["FAIL" if failed else "PASS", failed])
