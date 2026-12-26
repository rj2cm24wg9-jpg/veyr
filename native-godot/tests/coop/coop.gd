extends Node
## Two games on this machine, one a guest in the other's world: joining, seeing each other, a foe struck from afar, a
## blow taken by the guest, falling and being pulled up, talk, a land run by the guest alone, the hero sent home, and
## the line lost and found. The host starts the guest as a second process and is told what it saw through files.

const CARD := "user://coop_card.json"

var _checks := 0
var _failed := 0
var _guest := false
var _said: Array[String] = []


func ok(what: String, good: bool, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL ", what, "  ", seen)


func until(what: String, test: Callable, seconds := 12.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000)
	while Time.get_ticks_msec() < end:
		if test.call():
			ok(what, true)
			return true
		await get_tree().process_frame
	ok(what, false, "not within %d s" % int(seconds))
	return false


func _ready() -> void:
	_guest = "guest" in OS.get_cmdline_user_args()
	Engine.max_fps = 60
	Net.talked.connect(func(who: String, text: String, mine: bool) -> void:
		if not mine:
			_said.append(who + ": " + text))
	if _guest:
		await _as_guest()
	else:
		await _as_host()
	get_tree().quit(0 if _failed == 0 else 1)


func _clean() -> void:
	for name_ in DirAccess.get_files_at(Game.folder):
		DirAccess.remove_absolute(Game.folder + "/" + name_)


func _stage() -> Stage:
	var s := Stage.new()
	get_tree().root.add_child.call_deferred(s)
	await get_tree().process_frame
	await s.begin()
	return s


func _friend() -> Friend:
	for f in Fighter.all:
		if f is Friend:
			return f
	return null


func _goblin() -> Foe:
	for f in Foes.all:
		if f.kind == "goblin" and f.known:
			return f
	return null


## Moves both the realm's clock and the hero, as time would.
func _walk_to(s: Stage, at: Vector3) -> void:
	Game.realm._set_time = Game.realm.now() + 60_000_000
	s.hero.place_at(at)
	await Game.beat()


# ------------------------------------------------------------------ the host

func _as_host() -> void:
	Game.folder = "user://coop_host"
	_clean()
	ok("a journey", Game.begin(0, "Aldwin", {}) == "")
	var s := await _stage()
	await Game.beat()
	ok("the door opens", Net.open_door() == "", Net.problem)
	var args: PackedStringArray = ["--headless", "--path", ProjectSettings.globalize_path("res://"), "res://tests/coop/coop.tscn", "--", "guest", Net.code()]
	var pid := OS.create_process(OS.get_executable_path(), args)
	await until("the guest comes in", func() -> bool: return Net.peers.size() == 1, 30.0)
	await until("and is seen", func() -> bool: return _friend() != null and _friend().visible)
	if _friend() == null:
		OS.kill(pid)
		_end(s)
		return
	ok("by name", _friend().shown_name == "Wren", _friend().shown_name)
	await until("dressed", func() -> bool: return not _friend()._worn.is_empty())
	await until("the guest speaks", func() -> bool: return "Wren: hello there" in _said)
	Net.talk("well met")

	# the guest strikes one of our foes until it falls, and is paid
	var g := _goblin()
	g.home = Vector2(-3, -6)
	g.reset()
	Foes.held = true # it stands to be struck
	await until("the guest fells our goblin", func() -> bool: return not g.alive, 20.0)
	await until("the realm pays the guest", func() -> bool: return int(Game.realm.characters[_friend().id]["xp"]) > 0)
	Foes.held = false

	# a blow from our side reaches the guest, who falls and is pulled up
	var f := _friend()
	await get_tree().create_timer(0.5).timeout
	f.hurt(80, f.global_position + Vector3(2, 0, 0), {"src": "wolf"})
	f.hurt(80, f.global_position + Vector3(2, 0, 0), {"src": "wolf"})
	await until("the guest falls", func() -> bool: return f.dead and f.downed)
	s.hero.place_at(f.global_position + Vector3(0.8, 0, 0))
	await Game.beat()
	Near.look()
	Net._raise(Net.peers[f.cid])
	await until("and is pulled up", func() -> bool: return not f.dead)

	# our own journey is not to be ruled by a guest
	await until("the guest tried the host's rules in vain", func() -> bool: return "Wren: refused" in _said)

	# the guest goes to another land alone and runs it
	Game.realm._set_time = Game.realm.now() + 60_000_000
	Game.realm.world["flags"]["gate"] = true
	Game.realm._touch(&"world")
	await until("the guest goes to Harrenvale", func() -> bool: return f.zone == "kingdom", 20.0)
	ok("and is not seen here", not f.visible)
	await until("the realm lets it run that land", func() -> bool:
		var l: Variant = Game.realm._lease_of("kingdom")
		return l != null and l["ch"] == f.id)

	# we follow: the foes are ours to move again
	await _walk_to(s, Vector3(228, 0, 3))
	await until("we follow it", func() -> bool: return Land.zone == "kingdom" and f.visible, 15.0)
	await until("and run the land", func() -> bool: return Net.runs())

	# the line breaks and is found again
	Net._lines[0].close()
	await get_tree().create_timer(7.0).timeout
	ok("the guest is missed", Net.peers.values()[0].gone, Net.peers.values()[0].at)
	Net._lines[0] = HomeLine.open_door(Net._seal.topic)
	Net._listen(Net._lines[0])
	await until("and comes back", func() -> bool: return Net.peers.size() == 1 and not Net.peers.values()[0].gone and _friend() != null and _friend().visible, 20.0)

	await until("the guest goes home", func() -> bool: return Net.peers.is_empty(), 20.0)
	var end := Time.get_ticks_msec() + 15000
	while OS.is_process_running(pid) and Time.get_ticks_msec() < end:
		await get_tree().process_frame
	var card: Variant = JSON.parse_string(FileAccess.get_file_as_string(CARD)) if FileAccess.file_exists(CARD) else null
	ok("the guest's own checks", card is Dictionary and int(card["failed"]) == 0 and int(card["checks"]) >= 12, card)
	_end(s)


func _end(s: Stage) -> void:
	Net.shut_door()
	ok("the door is shut", not Net.active() and not Game.shared())
	Game.leave()
	s.queue_free()
	await get_tree().process_frame
	_clean()
	print("coop: %d checks, %d failed" % [_checks, _failed])
	print("RESULT PASS" if _failed == 0 else "RESULT FAIL")


# ------------------------------------------------------------------ the guest

func _as_guest() -> void:
	var wrong: Array[String] = []
	Game.folder = "user://coop_guest"
	_clean()
	DirAccess.remove_absolute(CARD)
	var code := OS.get_cmdline_user_args()[1]
	Game.begin(1, "Wren", {})
	Game.realm._give(Game.hero, "wood", 3) if Game.realm.has_method(&"_give") else null
	Game.leave()
	ok("a wrong code finds nobody", await Net.join(1, "ZZ") != "")
	var said := await Net.join(1, code)
	ok("joins", said == "", said)
	if said:
		_card(wrong)
		return
	ok("in the friend's world", Game.realm == null and Game.shared() and Game.world["code"] == code)
	var s := await _stage()
	await Game.beat()
	await until("sees the host", func() -> bool: return _friend() != null and _friend().visible and _friend().shown_name == "Aldwin")
	Net.talk("hello there")
	await until("hears an answer", func() -> bool: return "Aldwin: well met" in _said)
	await until("does not move the foes", func() -> bool: return not Net.runs() and Net.runner_of("over") != "")
	var g: Foe
	await until("a goblin comes near", func() -> bool:
		for f in Foes.all:
			if f.kind == "goblin" and f.alive and f.flat().distance_to(Vector2(-3, -6)) < 1.5:
				g = f
				return true
		return false)
	if g:
		s.hero.place_at(Vector3(g.global_position.x, 0, g.global_position.z - 1.4), 0.0)
		await Game.beat()
		await until("fells it by blows", func() -> bool:
			if s.hero.action == "" and g.alive:
				s.hero.place_at(Vector3(g.global_position.x, 0, g.global_position.z - 1.4), 0.0)
				s.hero.stamina = 100.0
				s.hero.attack(false)
			return not g.alive, 20.0)
		await until("is paid", func() -> bool: return int(Game.sheet["xp"]) > 0)
	await until("falls", func() -> bool: return s.hero.dead and s.hero.downed, 20.0)
	await until("stands again", func() -> bool: return not s.hero.dead and Game.hp > 1.0 and Game.hp < s.hero.max_hp, 20.0)
	var no := await Game.ask("delete_world")
	var no2 := await Game.ask("kick", {"name": "Aldwin"})
	if no.has("error") and no2.has("error"):
		Net.talk("refused")
	await until("the gate stands open", func() -> bool: return Game.flag("gate"))
	await get_tree().create_timer(0.5).timeout
	await s.behind(func() -> void: await s.put("kingdom", Vector3(0, 0, 8), 0.0))
	# the host's clock gave us the minute the road takes; the realm wants to see the way we came
	await Game.ask("heartbeat", {"zone": "over", "x": 228.0, "z": 3.0, "hp": Game.hp})
	await Game.beat()
	await until("moves this land's foes alone", func() -> bool: return Net.runs(), 15.0)
	await until("the host follows", func() -> bool: return _friend() != null and _friend().visible, 20.0)
	await until("and takes them over", func() -> bool: return not Net.runs(), 15.0)
	await until("loses the line", func() -> bool: return Net.state == "searching", 15.0)
	await until("finds it again", func() -> bool: return Net.state == "playing", 25.0)
	await until("sees the host again", func() -> bool: return _friend() != null and _friend().visible)
	await get_tree().create_timer(1.0).timeout
	var xp := int(Game.sheet["xp"])
	await Net.go_home()
	ok("is home", not Net.active() and not Game.playing())
	s.queue_free()
	Game.open(1)
	ok("with what was won", xp > 0 and int(Game.sheet["xp"]) == xp, [xp, Game.sheet.get("xp")])
	Game.leave()
	_card(wrong)
	_clean()


func _card(_wrong: Array[String]) -> void:
	var f := FileAccess.open(CARD, FileAccess.WRITE)
	f.store_string(JSON.stringify({"checks": _checks, "failed": _failed}))
	f.close()
