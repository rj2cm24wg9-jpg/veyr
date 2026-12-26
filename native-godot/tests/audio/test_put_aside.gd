extends Suite
## The console puts the game aside and brings it back (web/src/audio/player.ts hold(), web/src/audio/voice.ts): the music and
## the beds wait where they are, short sounds and speech end, and it all goes on without a press. The wait blocks this thread
## as the console's engine does (os_uwp.cpp suspend()), while the mixer, on its own thread, would play on.

const WAIT := 300


func test_the_music_and_the_wind_wait_and_go_on() -> void:
	await _sounding()
	var players := _long()
	check(players.size() >= 2, "music and at least one bed are sounding (%d)" % players.size())
	_tell(NOTIFICATION_APPLICATION_PAUSED)
	OS.delay_msec(100) # the mixer takes a moment to hear of it
	var at := players.map(_position)
	OS.delay_msec(WAIT)
	for i in players.size():
		near(_position(players[i]), at[i], 0.001, "%s waits" % players[i].get_parent().get_script().resource_path.get_file())
	_tell(NOTIFICATION_APPLICATION_RESUMED)
	OS.delay_msec(WAIT)
	for i in players.size(): # a bed is a short loop and may have come round to its start
		check(absf(_position(players[i]) - at[i]) > 0.05, "%s goes on" % players[i].get_parent().get_script().resource_path.get_file())
	_quiet()


func test_what_was_already_parked_stays_parked() -> void:
	await _sounding()
	var parked: AudioStreamPlayer = _long()[0]
	parked.stream_paused = true
	_tell(NOTIFICATION_APPLICATION_PAUSED)
	_tell(NOTIFICATION_APPLICATION_PAUSED) # said twice, it must not forget what it holds
	_tell(NOTIFICATION_APPLICATION_RESUMED)
	check(parked.stream_paused, "a piece that was waiting still waits")
	for p in _long():
		check(p == parked or not p.stream_paused, "everything else is let go")
	_quiet()


func test_a_cry_does_not_end_after_the_break() -> void:
	await _sounding()
	check(Sound.play(&"thunder"), "thunder rolls")
	check(Sound.pool.busy() > 0, "a short sound is on")
	_tell(NOTIFICATION_APPLICATION_PAUSED)
	same(Sound.pool.busy(), 0, "short sounds end when the game is put aside")
	_tell(NOTIFICATION_APPLICATION_RESUMED)
	check(Sound.play(&"thunder"), "and it can thunder again at once")
	_quiet()


## What the mixer reads is freed a frame or two later (sound.gd): no frame may pass while it is in the middle of a step.
func test_every_frame_waits_for_the_mixer() -> void:
	await _sounding()
	for aside: bool in [false, true]:
		if aside:
			_tell(NOTIFICATION_APPLICATION_PAUSED)
		var mixing := Semaphore.new()
		var mixer := Thread.new()
		mixer.start(func() -> void:
			AudioServer.lock()
			mixing.post()
			OS.delay_msec(WAIT)
			AudioServer.unlock())
		mixing.wait()
		var from := Time.get_ticks_msec()
		await frames(2)
		check(Time.get_ticks_msec() - from > WAIT / 2, "two frames wait for a step of the mixer%s" % (", also while aside" if aside else ""))
		mixer.wait_to_finish()
	_tell(NOTIFICATION_APPLICATION_RESUMED)
	_quiet()


func test_coming_back_without_having_left_changes_nothing() -> void:
	await _sounding()
	var n := _long().size()
	_tell(NOTIFICATION_APPLICATION_RESUMED)
	same(_long().size(), n, "still sounding")
	_quiet()


func _sounding() -> void:
	Sound.mute(false)
	Sound.ambience("over", 12.0, "storm")
	for i in 600:
		await get_tree().process_frame
		if _long().size() >= 2 and Sound.themes.playing != &"" or _music() and _long().size() >= 2:
			return


func _music() -> bool:
	return _long().any(func(p: AudioStreamPlayer) -> bool: return p.bus == &"Music")


## Everything that plays on and on, not counting the pool's short sounds.
func _long() -> Array:
	var all := []
	for part: Node in [Sound.soundtrack, Sound.themes, Sound.beds]:
		for p in part.get_children():
			if (p is AudioStreamPlayer or p is AudioStreamPlayer3D) and p.playing:
				all.append(p)
	return all


func _position(p: Node) -> float:
	return p.get_playback_position()


func _tell(what: int) -> void:
	get_tree().root.propagate_notification(what)


func _quiet() -> void:
	Sound.silence()
	Sound.ambience("", 12.0)
	Sound.soundtrack.stop_all()
	Sound.themes.stop_all()
