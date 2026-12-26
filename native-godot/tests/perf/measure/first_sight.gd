extends "res://tests/perf/measure/two_consoles.gd"
## What the graphics card's driver still has to make once the curtain is up. A console keeps none of it from one start to
## the next, and a picture that needs a new one waits for it. The counts are the engine's own and true on any machine; the
## times are this machine's. A drawn game, and a friend without a screen who comes to it:
##   xvfb-run -a godot --headless --path native-godot res://tests/perf/measure/first_sight.tscn

const KINDS := ["2D", "mesh", "surface", "draw", "finer"]


func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if args.has("console"):
		var c := SeeingConsole.new()
		add_child(c)
		c.begin(args)
		return
	_server.listen(0, "127.0.0.1")
	_port = 20000 + (OS.get_process_id() * 7) % 20000
	_host = _start("Ash", true)
	for i in 4: # the first picture of the land takes this card half a minute
		if not _host.ask(["sights", true]).lifted:
			_until(_host, func(d: Dictionary) -> bool: return d.lifted, "sights", i == 3)
	var s: Dictionary = _host.ask(["sights"])
	print("behind the curtain: %s; the longest picture %d ms" % [_words(s.made), s.worst])
	_guest = _start("Bea")
	var see: Dictionary = _host.ask(["see"])
	# a friend in armour, come to somebody who has none yet
	_host.ask(["open"])
	for item: String in ["arm_steel_chest", "arm_hound_legs", "arm_bk_head", "arm_steel_kite", "wpn_iron_sword"]:
		_guest.ask(["put_on", item])
	_event("nothing at all", [], 5)
	# not among the counts, for the engine counts only what draws the world: a program made here makes the longest picture longer
	_event("the picture gets smaller", [["picture", 0.9]], 6)
	_event("and as large as before", [["picture", 1.0]], 6)
	_event("smaller once more", [["picture", 0.9]], 6)
	_host.ask(["picture", 1.0])
	_guest.ask(["join", "127.0.0.1:%d" % _port])
	_until(_host, func(d: Dictionary) -> bool: return not d.asking.is_empty())
	_event("somebody at the door", [], 4)
	_event("a friend in armour comes in", [["allow", true], ["watch_friend"]], 20)
	_guest.ask(["write", "Well met."])
	_event("they write", [], 5)
	_guest.ask(["throw_ember"])
	_event("their ember", [], 10)
	_event("a look all round", [["turn"]], 18)
	_event("our own ember", [["throw_ember"]], 10)
	_event("a hit, and foes near by", [["fight_on", true]], 16)
	_host.ask(["fight_on", false])
	_event("a foe falls", [["fell_foe", _foe(false)]], 8)
	_event("the pick, and rock", [["swap"], ["dig_on", 3.0]], 16)
	_host.ask(["dig_on", INF])
	_event("the first boss", [["go_to_foe", _foe(true)]], 10)
	for page: String in ["bag", "craft", "journal", "pause", "options", "controls", "credits", "together", "talk"]:
		_event("page: " + page, [["screen", page]], 3)
	_event("no page", [["screen", ""], ["stand", see.home, Vector3.FORWARD]], 5)
	_event("our own armour", [["put_on", "arm_iron_chest"], ["put_on", "arm_leather_legs"], ["put_on", "arm_iron_head"], ["put_on", "arm_iron_shield"]], 12)
	_event("a blow that hurts", [["bleed"]], 8)
	_event("a death, and waking", [["die"]], 24)
	for c: Far in [_host, _guest]:
		c.line.stream_peer.disconnect_from_host()
	OS.delay_msec(800)
	for c: Far in [_host, _guest]:
		if OS.is_process_running(c.pid):
			OS.kill(c.pid)
		_sweep(c.folder)
	get_tree().quit()


func _foe(boss: bool) -> int:
	return _host.ask(["foe_like", boss])


## Does it, lets some pictures pass, and says what the driver had to make for them.
func _event(what: String, asks: Array, pictures := 8) -> void:
	var before: Dictionary = _host.ask(["sights"])
	for a: Array in asks:
		_host.ask(a)
	var end := Time.get_ticks_msec() + 25000
	var now := before
	while now.pictures < before.pictures + pictures and Time.get_ticks_msec() < end:
		OS.delay_msec(20)
		now = _host.ask(["sights", true])
	now = _host.ask(["sights"])
	var made: Array = []
	for i in KINDS.size():
		made.append(now.made[i] - before.made[i])
	print("%-30s %s   longest picture %4d ms, usual %3d" % [what, _words(made), now.worst, now.usual])


static func _words(made: Array) -> String:
	var out := ""
	for i in KINDS.size():
		out += "%s %-4d " % [KINDS[i], made[i]]
	return out
