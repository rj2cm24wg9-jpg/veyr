extends SceneTree
## Writes res://audio/bus_layout.tres, the mixing desk of web/src/game/engine/audio.ts in Godot's terms.
##   godot --headless --path native-godot -s res://tools/audio/bus_layout.gd


func _init() -> void:
	while AudioServer.bus_count > 1:
		AudioServer.remove_bus(1)
	while AudioServer.get_bus_effect_count(0) > 0:
		AudioServer.remove_bus_effect(0, 0)
	for name: String in ["Music", "Ambience", "Effects", "Voice", "Interface", "Chat"]:
		AudioServer.add_bus()
		var i := AudioServer.bus_count - 1
		AudioServer.set_bus_name(i, name)
		AudioServer.set_bus_send(i, &"Master")
	_comp("Effects")
	_room("Effects", 0.55)
	_comp("Ambience")
	_room("Ambience", 0.35)
	_comp("Interface")
	_room("Voice", 0.14)
	# the last guard: nothing leaves above -1 dBFS, the master volume of 0.9 included
	var limit := AudioEffectHardLimiter.new()
	limit.ceiling_db = -0.3
	AudioServer.add_bus_effect(0, limit)
	ResourceSaver.save(AudioServer.generate_bus_layout(), "res://audio/bus_layout.tres")
	quit()


## web: threshold -16 dB after the effects slider (0.8), ratio 3.5, attack 6 ms, release 220 ms
func _comp(bus: String) -> void:
	var c := AudioEffectCompressor.new()
	c.threshold = -14.0
	c.ratio = 3.5
	c.attack_us = 6000.0
	c.release_ms = 220.0
	AudioServer.add_bus_effect(AudioServer.get_bus_index(bus), c)


func _room(bus: String, send: float) -> void:
	var r := AudioEffectReverb.new()
	r.predelay_msec = 22.0
	r.predelay_feedback = 0.0
	r.room_size = 0.75
	r.damping = 0.6
	r.hipass = 0.2
	r.dry = 1.0
	r.wet = 0.14 * send
	AudioServer.add_bus_effect(AudioServer.get_bus_index(bus), r)
