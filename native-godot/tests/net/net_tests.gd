extends Node
## Two to five whole games, each in a process of its own, joined over real sockets on this machine. It runs on the wall
## clock, because a network does. By hand, with everything the consoles print:
##   godot --headless --path native-godot res://tests/net/net_tests.tscn -- loud

const PATIENCE := 15.0

class Console:
	extends RefCounted
	var name := ""
	var pid := 0
	var line: PacketPeerStream
	var folder := ""

	func ask(what: Array) -> Variant:
		tell(what)
		return told(what)

	## Asked, and not waited for: `told` hears the answer.
	func tell(what: Array) -> void:
		line.put_var(what)

	func told(what: Array = []) -> Variant:
		var end := Time.get_ticks_msec() + 20000
		while Time.get_ticks_msec() < end:
			(line.stream_peer as StreamPeerTCP).poll()
			if line.get_available_packet_count() > 0:
				return line.get_var()
			OS.delay_msec(2)
		push_error("%s does not answer %s" % [name, what])
		return null

	func see() -> Dictionary:
		var s: Variant = ask(["see"])
		return s if s is Dictionary else {}

const CAMP_FOES := 4 ## three goblins and the redcap
const LAND_FOES := 22 ## the web's 25 of this land, less eleven animals without a body and the wolf by the ring, and the nine of its caves
var _checks := 0
var _failed := 0
var _server := TCPServer.new()
var _all: Array[Console] = []
var _port := 0
var _loud := false


func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if args.has("console"):
		var c := TestConsole.new()
		add_child(c)
		c.begin(args)
		return
	_loud = args.has("loud")
	_server.listen(0, "127.0.0.1")
	# ports of our own, within what an Xbox allows, so that two runs side by side never meet
	_port = 20000 + (OS.get_process_id() * 7) % 20000
	var t := Time.get_ticks_msec()
	_plain()
	_play()
	for c in _all:
		c.line.stream_peer.disconnect_from_host()
	OS.delay_msec(300)
	for c in _all:
		if OS.is_process_running(c.pid):
			OS.kill(c.pid)
		_sweep(c.folder)
	print("%.0f s with %d consoles" % [(Time.get_ticks_msec() - t) / 1000.0, _all.size()])
	print("RESULT %s: %d checks, %d failed" % ["FAIL" if _failed else "PASS", _checks, _failed])
	get_tree().quit(1 if _failed else 0)


func ok(good: bool, what: String, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
		print("  FAIL %s   %s" % [what, seen])


func same(got: Variant, want: Variant, what: String) -> void:
	ok(got == want, what, "got %s, want %s" % [got, want])


## Waits until `what` holds of what a console sees; a check that fails says what it saw instead.
func until(c: Console, what: String, holds: Callable, patience := PATIENCE) -> Dictionary:
	var end := Time.get_ticks_msec() + int(patience * 1000.0)
	var s := c.see()
	while not (s and holds.call(s)) and Time.get_ticks_msec() < end:
		OS.delay_msec(25)
		s = c.see()
	var short := s.duplicate()
	short.erase("bag")
	ok(s and holds.call(s), what, short)
	return s


## Somebody or something a console may not know of yet.
func who(d: Dictionary, name_: String) -> Dictionary:
	return d.friends.get(name_, {"id": 0, "pos": Vector3.INF, "last": Vector3.INF, "hp": INF, "held": "?", "shown": false, "worn": "", "drawn": "", "fares": "", "tag": ""})


func foe(d: Dictionary, n: int) -> Dictionary:
	return d.foes.get(n, {"kind": "", "pos": Vector3.INF, "hp": INF, "max": INF, "state": -1, "puppet": false, "target": ""})


## Somebody new stands at the door until the host has said yes.
func let_in(host: Console, name_: String) -> void:
	until(host, "%s asks %s to be let in" % [name_, host.name], func(d: Dictionary) -> bool: return d.asking == [name_])
	host.ask(["allow", true])


func start(names: Array) -> Array[Console]:
	var out: Array[Console] = []
	for n: String in names:
		var c := Console.new()
		c.name = n
		c.folder = "user://net_test_%d_%s" % [OS.get_process_id(), n]
		_sweep(c.folder)
		var args := ["--headless", "--path", ProjectSettings.globalize_path("res://"), scene(), "--",
			"console", "name=" + n, "folder=" + c.folder, "port=%d" % _port, "find=%d" % (_port + 1), "line=%d" % _server.get_local_port()]
		c.pid = OS.create_process(OS.get_executable_path(), args, false)
		# one after another, so that each line is known to be the right one
		var end := Time.get_ticks_msec() + 60000
		while not _server.is_connection_available() and Time.get_ticks_msec() < end:
			OS.delay_msec(10)
		c.line = PacketPeerStream.new()
		c.line.input_buffer_max_size = 1 << 22
		c.line.output_buffer_max_size = 1 << 22
		c.line.stream_peer = _server.take_connection()
		_all.append(c)
		out.append(c)
	return out


## What a console is started with.
func scene() -> String:
	return "res://tests/net/net_tests.tscn"


func _sweep(folder: String) -> void:
	if not DirAccess.dir_exists_absolute(folder):
		return
	for f in DirAccess.get_files_at(folder):
		DirAccess.remove_absolute(folder.path_join(f))
	DirAccess.remove_absolute(folder)
	DirAccess.remove_absolute(folder + ".cfg")


## What needs no network.
func _plain() -> void:
	for p: int in [Net.PORT, Net.FIND_PORT]:
		ok(p >= 1025 and p <= 49151, "a port an Xbox app may use", p)
	same(Net.clean("  a\n\tb\u200b\u202e  c ", 120), "a b c", "a line is one line of plain text")
	same(Net.clean("x".repeat(500), 120).length(), 120, "and no longer than it may be")
	same(Net.clean("[b]Ünï[/b]", 120), "[b]Ünï[/b]", "with its own letters left alone")
	same(Net.plain_code(" k7x-4p2 "), "K7X4P2", "a world's code however it is typed")
	same("".join(PadBoard.CODE).length(), Net.CODE_LETTERS.length(), "the board has the letters of a code")
	ok(Array(Net.CODE_LETTERS.split("")).all(func(c: String) -> bool: return c in "".join(PadBoard.CODE)), "every one of them")
	same(Net.parse("192.168.1.20"), {"host": "192.168.1.20", "port": Net.PORT}, "an address")
	same(Net.parse(" 10.0.0.2:30000 "), {"host": "10.0.0.2", "port": 30000}, "and one with a port")
	for bad: String in ["", "192.168.1", "256.1.1.1", "a.b.c.d", "1.2.3.4:x", "1.2.3.4:70000", "1.2.3.4:5:6", "fe80::1"]:
		same(Net.parse(bad), {}, "no address: " + bad)
	var ask := NetFinder.everyone(["192.168.1.20"] as Array[String])
	ok(ask.has("192.168.1.1") and ask.has("192.168.1.254") and ask.has("255.255.255.255") and not ask.has("192.168.1.20"), "everybody near is asked, but not ourselves")
	var t := NetTrail.new()
	t.add(1.0, Vector3.ZERO, 0.0)
	t.add(1.1, Vector3(1, 0, 0), 0.0)
	ok(t.where(1.05 + t.late()).pos.is_equal_approx(Vector3(0.5, 0, 0)), "drawn between two reports", t.where(1.05 + t.late()))
	for i in 60:
		t.add(1.2 + i * 0.3, Vector3(1, 0, 0), 0.0)
	same(t.late(), NetTrail.MOST, "further behind where word comes seldom, but not without end")
	t = NetTrail.new()
	t.add(1.1, Vector3(1, 0, 0), 0.0)
	same(t.where(9.0).pos, Vector3(1, 0, 0), "never past the last")
	t.add(1.2, Vector3(50, 0, 0), 0.0)
	same(t.where(1.21).pos, Vector3(50, 0, 0), "a revival is not a slide across the map")
	ok(not Coop._floats(PackedFloat32Array([NAN, 0]), 2) and not Coop._floats([0.0, 0.0], 2) and Coop._floats(PackedFloat32Array([1, 2]), 2), "reports are looked at")


func _play() -> void:
	var c := start(["Ash", "Bea", "Cole"])
	var ash := c[0]
	var bea := c[1]
	var cole := c[2]
	for part: Callable in [_find_and_join.bind(ash, bea), _presence.bind(ash, bea), _foes.bind(ash, bea), _bram.bind(ash, bea), _rock.bind(ash, bea), _far_camp.bind(ash, bea),
			_third.bind(ash, bea, cole), _chat.bind(ash, bea, cole), _menus.bind(ash, bea), _saves.bind(ash, bea),
			_put_aside.bind(ash, bea, cole), _network_blips.bind(ash, bea, cole), _turned_away.bind(ash, bea), _home_again.bind(ash, bea), _other_way_round.bind(ash, bea, cole)]:
		var t := Time.get_ticks_msec()
		part.call()
		print("%s %s (%.1f s)" % ["FAIL" if _failed else "ok  ", part.get_method(), (Time.get_ticks_msec() - t) / 1000.0])
		if _failed: # what follows stands on what came before
			return


func _find_and_join(ash: Console, bea: Console) -> void:
	# each has a hill of their own before they meet
	ash.ask(["swap"])
	ash.ask(["dig", 6, 0.0])
	ash.ask(["swap"])
	bea.ask(["swap"])
	bea.ask(["dig", 3, 4.0])
	bea.ask(["swap"])
	ok(ash.see().rock != bea.see().rock, "two different hills to begin with")
	same(ash.ask(["write", "anyone?"]), "Nobody is here to read that.", "nobody to write to when alone")
	same(ash.ask(["open"]), "", "the world opens")
	same(bea.ask(["look"]), OK, "the other looks for worlds")
	var s := until(bea, "and finds it", func(d: Dictionary) -> bool: return d.worlds.size() == 1)
	if s.worlds.is_empty():
		return
	var h := ash.see()
	same([s.worlds[0].name, s.worlds[0].code, s.worlds[0].players, s.worlds[0].max, s.worlds[0].proto], ["Ash", h.code, 1, 4, Net.PROTO], "with its name, its code and how full it is")
	ok(h.code.length() == 6 and h.party == [true, "Ash's Realm", h.code], "the host reads the code on the screen", h.party)
	same(bea.ask(["join_code", "abc"]), "A world code is six letters and numbers.", "half a code is no code")
	same(bea.ask(["join_code", h.code.to_lower()]), "", "knocks with the code")
	until(ash, "the host is asked", func(d: Dictionary) -> bool: return d.asking == ["Bea"])
	s = until(bea, "and the guest is told to wait", func(d: Dictionary) -> bool: return d.waits == "Waiting for the host to let you in...")
	ok(not s.visiting and ash.see().roster == ["Ash"] and ash.see().friends.is_empty(), "outside, until there is an answer", s.roster)
	ash.ask(["allow", false])
	s = until(bea, "a no is a no", func(d: Dictionary) -> bool: return d.state == Net.ALONE and not d.said.is_empty())
	same(s.said.back(), "Ash did not let you in.", "in plain words")
	same(bea.ask(["join", "%s:%d" % ["127.0.0.1", _port]]), "", "knocks again, at the address")
	let_in(ash, "Bea")
	s = until(bea, "and stands in it", func(d: Dictionary) -> bool: return d.arrived)
	until(bea, "and reads the same code, for whoever else wants to come", func(d: Dictionary) -> bool: return d.party == [true, "Ash's Realm", h.code])
	same(s.roster, ["Ash", "Bea"], "who is here")
	h = until(ash, "the host sees the guest", func(d: Dictionary) -> bool: return d.friends.has("Bea") and who(d, "Bea").shown)
	same(s.rock, h.rock, "the same rock")
	same(s.foes.size(), h.foes.size(), "the same foes")
	same([s.foes.size(), s.group], [LAND_FOES + 1, LAND_FOES + 1], "and none of the guest's own left over")
	ok(s.foes.values().all(func(f: Dictionary) -> bool: return f.puppet) and h.foes.values().all(func(f: Dictionary) -> bool: return not f.puppet), "moved by the host alone")
	ok(h.friends.Bea.last.distance_to(h.pos) < 4.0, "they start side by side", h.friends.Bea.last)


func _presence(ash: Console, bea: Console) -> void:
	same([ash.ask(["holds_back"]), bea.ask(["holds_back"])], [[0.0], [0.0]], "no word is held back on a way that gets slower")
	bea.ask(["stand", Vector3(-1.5, 0.1, 20), Vector3.FORWARD])
	until(ash, "a guest is where they stand", func(d: Dictionary) -> bool: return who(d, "Bea").pos.distance_to(Vector3(-1.5, 0.1, 20)) < 0.3)
	bea.ask(["walk", true])
	var last := Vector3(-1.5, 0.1, 20)
	var steps := 0
	var worst := 0.0
	for i in 30:
		OS.delay_msec(33)
		var at: Vector3 = ash.see().friends.Bea.pos
		steps += int(at.z < last.z - 0.01)
		worst = maxf(worst, at.distance_to(last))
		last = at
	bea.ask(["walk", false])
	ok(steps > 15 and worst < 1.5, "a walk is seen as a walk, not as jumps", [steps, worst])
	OS.delay_msec(400)
	var b := bea.see()
	ok(ash.see().friends.Bea.pos.distance_to(b.pos) < 0.15, "and ends where it ended", [ash.see().friends.Bea.pos, b.pos])
	ash.ask(["stand", Vector3(2, 0.1, 20), Vector3.FORWARD])
	until(bea, "the guest sees the host too", func(d: Dictionary) -> bool: return who(d, "Ash").pos.distance_to(Vector3(2, 0.1, 20)) < 0.3)
	same(ash.see().friends.Bea.held, "wpn_stone_knife", "with what they hold")
	bea.ask(["swap"])
	until(ash, "and what they change to", func(d: Dictionary) -> bool: return who(d, "Bea").held == "wpn_stone_pick")
	bea.ask(["swap"])
	bea.ask(["put_on", "arm_iron_chest"])
	until(ash, "and what they put on, on the body itself", func(d: Dictionary) -> bool: return who(d, "Bea").worn == "-i---" and who(d, "Bea").drawn == "-i---")
	for bad: Variant in ["-i---", [PackedInt32Array([1]), "-i---", "", ""], [PackedInt32Array([0, 0, 0, 0, 0, 0]), "?????", "", ""], [PackedInt32Array([0, 0, 0, 0, 0, 0]), "-----", "no_such_thing", ""]]:
		bea.ask(["forge", &"look", bad])
	OS.delay_msec(200)
	same(who(ash.see(), "Bea").worn, "-i---", "nonsense is not put on")


func _foes(ash: Console, bea: Console) -> void:
	var h := ash.see()
	var boss := -1
	for n: int in h.foes:
		if h.foes[n].kind == "cookie":
			boss = n
	var named := func(key: String) -> int: return h.foes.keys().filter(func(n: int) -> bool: return h.foes[n].get("key") == key)[0]
	same(h.foes[boss].max, float(CombatRules.boss_hp(GameData.bosses.cookie, 2)), "a boss for two")
	until(bea, "for the guest as well", func(d: Dictionary) -> bool: return foe(d, boss).max == h.foes[boss].max)
	# the guest walks up to a wolf that hunts alone; the host stays in the village
	var g: int = named.call("w2")
	var den: Vector3 = h.foes[g].pos
	bea.ask(["stand", den + Vector3(0, 0.1, -5), Vector3.BACK]) # on its other side is the way down into Fernhollow Burrow
	until(ash, "a foe goes for the guest who is near it", func(d: Dictionary) -> bool: return foe(d, g).state != SliceFoe.IDLE and foe(d, g).target == "Bea")
	until(bea, "and strikes them", func(d: Dictionary) -> bool: return d.hp < 100.0)
	until(ash, "which the host sees", func(d: Dictionary) -> bool: return who(d, "Bea").hp < 100.0)
	same(ash.see().hp, 100.0, "and is not hurt by")
	# far off or too strong is no blow
	bea.ask(["forge", &"hit", [boss, 9999, false]])
	OS.delay_msec(300)
	same(ash.see().foes[boss].hp, h.foes[boss].hp, "a blow from across the wood is no blow")
	bea.ask(["forge", &"hit", [g, 7, false]])
	var s := until(ash, "one from close by lands, as hard as it was", func(d: Dictionary) -> bool: return foe(d, g).hp == 27.0) # and no harder than the weapon: test_blows.gd
	var xp: int = bea.see().xp
	for i in 40:
		var b := bea.see()
		if not b.foes.has(g):
			break
		bea.ask(["heal"])
		bea.ask(["stand", b.foes[g].pos + Vector3(0, 0.05, 1.3), Vector3.FORWARD])
		OS.delay_msec(120)
		bea.ask(["strike"])
		OS.delay_msec(330)
	until(bea, "the guest fells it", func(d: Dictionary) -> bool: return not d.foes.has(g) and d.xp == xp + 12)
	until(ash, "for both of them, and it pays the one who was there", func(d: Dictionary) -> bool: return not d.foes.has(g) and d.xp == 0)
	bea.ask(["heal"])
	bea.ask(["stand", Vector3(-1.5, 0.1, 20), Vector3.FORWARD])
	_embers_fly(ash, bea, boss)
	# a parry is decided where the hero is, and felt where the foe is
	var g2: int = named.call("w7") # one that has not been roused yet, so it is where it stood
	var at: Vector3 = ash.see().foes[g2].pos
	bea.ask(["stand", at + Vector3(0, 0.1, 1.6), Vector3.FORWARD])
	OS.delay_msec(300)
	bea.ask(["heal"])
	bea.ask(["ready_to_parry"])
	OS.delay_msec(100)
	ash.ask(["foe_strikes", g2, "Bea"])
	var opened := false
	for i in 40:
		opened = opened or ash.ask(["opened_by_parry", g2])
		OS.delay_msec(10)
	ok(opened, "a guest's parry opens the host's foe")
	bea.ask(["stand", Vector3(-1.5, 0.1, 20), Vector3.FORWARD])
	bea.ask(["heal"])
	# the boss falls for everybody, and the host's save and the guest's both know it
	ash.ask(["fell_foe", boss])
	# he pays at once, and the quests he ends a step later: each console is asked for all of it
	var due := int(GameData.bosses.cookie.xp) + int(GameData.quest("q_bell").rewards.xp) + int(GameData.quest("q_cookie").rewards.xp)
	s = until(ash, "Cookie falls", func(d: Dictionary) -> bool: return d.flags.has("cookie") and d.xp >= due)
	var b := until(bea, "for the guest as well", func(d: Dictionary) -> bool: return d.flags.has("cookie") and d.xp >= xp + 12 + due)
	OS.delay_msec(500) # nor any of it twice
	s = ash.see()
	b = bea.see()
	same([s.xp, b.xp - xp - 12], [due, due], "with the same reward")


## The second boss, met by the guest alone: the host stays in the village.
func _bram(ash: Console, bea: Console) -> void:
	var is_bram := func(d: Dictionary) -> bool: return d.foes.values().any(func(f: Dictionary) -> bool: return f.kind == "bram")
	var h := until(ash, "after Cookie comes Bram", is_bram)
	until(bea, "for the guest as well", is_bram)
	var n: int = h.foes.keys().filter(func(k: int) -> bool: return h.foes[k].kind == "bram")[0]
	same(h.foes[n].max, float(CombatRules.boss_hp(GameData.bosses.bram, 2)), "a boss for two")
	var glade: Vector3 = ash.ask(["glade"])
	ok(bea.see().foes[n].centre.distance_to(glade) < 0.01, "in the same grove", bea.see().foes[n])
	bea.ask(["heal"])
	var whole: float = bea.see().hp
	bea.ask(["stand", glade + Vector3(0, 0.3, 5), Vector3.FORWARD])
	until(ash, "he wakes for the guest", func(d: Dictionary) -> bool: return foe(d, n).get("now", 0) == Bram.INTRO and foe(d, n).target == "Bea")
	var s := until(bea, "who hears it", func(d: Dictionary) -> bool: return d.speech.contains("Now the old wood cuts back"))
	ok(s.foes[n].puppet, "from a Bram the host moves")
	until(ash, "he fights", func(d: Dictionary) -> bool: return foe(d, n).get("now", 0) > Bram.INTRO)
	var seen := {}
	var least := INF
	for i in 300: # he may have to walk round the altar first
		s = bea.see()
		seen[s.foes[n].now] = true
		least = minf(least, s.hp)
		if s.hp < 50.0:
			bea.ask(["heal"])
		if least < whole and [Bram.WIND, Bram.CHARGE_TELL].any(func(m: int) -> bool: return seen.has(m)):
			break
		OS.delay_msec(50)
	ok([Bram.WIND, Bram.CHARGE_TELL].any(func(m: int) -> bool: return seen.has(m)), "the guest sees his blow coming", seen)
	ok(least < whole, "and feels it", [least, whole])
	bea.ask(["heal"])
	ash.ask(["hurt_foe", n, int(h.foes[n].max * 0.55)])
	var angry := func(d: Dictionary) -> bool: return foe(d, n).get("phase", 1) == 2 and d.foes.values().any(func(f: Dictionary) -> bool: return f.kind == "called")
	until(ash, "at half he calls a goblin", angry)
	until(bea, "for the guest as well", angry)
	until(ash, "and rages", func(d: Dictionary) -> bool: return foe(d, n).now not in [Bram.ENRAGE, Bram.INTRO])
	bea.ask(["heal"])
	ash.ask(["press", n])
	until(bea, "the roots answer under the guest", func(d: Dictionary) -> bool: return foe(d, n).get("roots", 0) == 1)
	bea.ask(["heal"])
	var xp: int = bea.see().xp
	var hxp: int = ash.see().xp
	ash.ask(["fell_foe", n])
	var fallen := func(d: Dictionary) -> bool: return d.flags.has("bram") and not d.foes.values().any(func(f: Dictionary) -> bool: return f.kind in ["bram", "called"])
	s = until(ash, "he falls, and his goblin goes", fallen)
	same(s.xp - hxp, 700, "the host is paid")
	s = until(bea, "for the guest as well", fallen)
	same(s.xp - xp, 700, "and so is the guest")
	bea.ask(["heal"])
	bea.ask(["stand", Vector3(-1.5, 0.1, 20), Vector3.FORWARD])


func _embers_fly(ash: Console, bea: Console, g: int) -> void:
	var at: Vector3 = ash.see().foes[g].pos
	var had: float = ash.see().foes[g].hp
	for c: Console in [ash, bea]: # both, or Cookie's quest would later pay one of them alone
		ok(c.ask(["meet_tanic"]), c.name + " has the ember from Tanic")
	bea.ask(["forge", &"burn", [g, 14]])
	OS.delay_msec(200)
	same(ash.see().foes[g].hp, had, "no burn without an ember")
	bea.ask(["stand", at + Vector3(0, 0.1, 9), Vector3.FORWARD])
	OS.delay_msec(200)
	ok(bea.ask(["throw_ember"]), "a guest throws the ember")
	var seen := false
	for i in 40:
		seen = seen or int(ash.ask(["bolts"])) > 0
		OS.delay_msec(10)
	ok(seen, "and the host sees it fly")
	same(who(ash.see(), "Bea").tag, "Fighting", "and who is at it")
	var s := until(ash, "it burns a foe from nine metres", func(d: Dictionary) -> bool: return foe(d, g).hp < had)
	same(had - s.foes[g].hp, 14.0 * SliceFoe.FIRE, "as hard as an ember is on a great foe")
	bea.ask(["forge", &"burn", [g, 14]])
	OS.delay_msec(200)
	same(ash.see().foes[g].hp, s.foes[g].hp, "and only once")
	had = s.foes[g].hp
	bea.ask(["stand", at + Vector3(0, 0.1, 14.5), Vector3.FORWARD])
	OS.delay_msec(200)
	bea.ask(["throw_ember"])
	OS.delay_msec(650)
	ok(bea.ask(["throw_ember"]), "a second one while the first may still be flying")
	# he may be dizzy from a spin of his own when one of them lands: then that one counts 1.3 times. One alone is never as much as two
	var burn := roundf(14.0 * SliceFoe.FIRE)
	var dizzy := roundf(14.0 * SliceFoe.FIRE * 1.3)
	s = until(ash, "both burn", func(d: Dictionary) -> bool: return had - foe(d, g).hp in [2.0 * burn, burn + dizzy, 2.0 * dizzy])
	bea.ask(["stand", Vector3(-1.5, 0.1, 20), Vector3.FORWARD])
	bea.ask(["heal"])


func _rock(ash: Console, bea: Console) -> void:
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	for x: Console in [ash, bea]:
		x.ask(["swap"])
	# on the slope, which is 1.2 m high here: any lower is inside the hill, and they would fall while they dig
	ash.ask(["stand", hill + Vector3(12.5, 1.4, -1), Vector3.LEFT])
	OS.delay_msec(200)
	var was: int = ash.see().rock
	bea.ask(["stand_and_dig", hill + Vector3(12.5, 1.4, 1), Vector3.LEFT, 5, 1.0])
	var s := bea.see()
	ok(s.rock != was, "a guest's swing is seen at once by the guest")
	until(ash, "and then by the host", func(d: Dictionary) -> bool: return d.rock == s.rock)
	ok(not (ash.ask(["report"]) as String).contains("was refused"), "who judges it by where it was struck, however late the quick word of that is")
	# both at once, in the same place: each hears the swings in another order
	for i in 6:
		bea.ask(["dig", 1, 0.2])
		ash.ask(["dig", 1, 0.0])
	OS.delay_msec(400)
	same(bea.see().rock, ash.see().rock, "two picks in one hole leave one hole")
	until(bea, "and the host's word agrees", func(d: Dictionary) -> bool: return d.ground == "same")
	was = ash.see().rock
	bea.ask(["forge", &"dig", [hill + Vector3(0, 6, 0), Player.DIG_RADIUS, 1]])
	bea.ask(["forge", &"dig", [hill + Vector3(12, 1, 0), 9.0, 1]])
	bea.ask(["forge", &"dig", [hill + Vector3(12, 1, 0), Player.DIG_RADIUS, 9]])
	bea.ask(["forge", &"dig", "nonsense"])
	bea.ask(["forge", &"hero", PackedFloat32Array([NAN, 0, 0, 0, 0, 0, 0, 0])])
	OS.delay_msec(300)
	same(ash.see().rock, was, "nobody digs from afar, wider or harder than their pick")
	until(bea, "whoever was refused is given the rock again", func(d: Dictionary) -> bool: return d.ground == "mended" and d.rock == was)
	bea.ask(["spoil"])
	ok(bea.see().rock != was, "rock that differs through some fault")
	until(bea, "is noticed and mended", func(d: Dictionary) -> bool: return d.rock == was)
	bea.ask(["bury"])
	until(bea, "whoever the mended rock would close around is back in the village", func(d: Dictionary) -> bool: return d.rock == was and d.pos.distance_to(d.home) < 1.0)
	for x: Console in [ash, bea]:
		x.ask(["swap"])


func _third(ash: Console, bea: Console, cole: Console) -> void:
	cole.ask(["join", "127.0.0.1"])
	let_in(ash, "Cole")
	var s := until(cole, "a third joins by address", func(d: Dictionary) -> bool: return d.arrived and d.friends.size() == 2 and who(d, "Bea").shown)
	same(s.rock, ash.see().rock, "and gets the rock as it is now")
	ok(not s.flags.has("cookie") and s.foes.size() >= LAND_FOES, "and the foes that are left", s.foes)
	bea.ask(["stand", Vector3(-3, 0.1, 12), Vector3.FORWARD])
	until(cole, "guests see each other", func(d: Dictionary) -> bool: return who(d, "Bea").pos.distance_to(Vector3(-3, 0.1, 12)) < 0.3)
	until(bea, "both ways", func(d: Dictionary) -> bool: return d.friends.has("Cole") and who(d, "Cole").shown)
	same([s.friends.Bea.held, s.friends.Bea.worn], [ash.see().friends.Bea.held, "-i---"], "with what they hold and wear")


func _chat(ash: Console, bea: Console, cole: Console) -> void:
	var has := func(line: String) -> Callable: return func(d: Dictionary) -> bool: return d.shown.has(line)
	bea.ask(["write", "Over here!"])
	for c: Console in [ash, bea, cole]:
		until(c, c.name + " reads a guest's line", has.call("Bea: Over here!"))
	ash.ask(["write", "[color=red]Coming[/color]\n now"])
	until(cole, "a guest reads the host's, as plain letters", has.call("Ash: [color=red]Coming[/color] now"))
	var before: int = ash.see().lines.size()
	for i in 12:
		bea.ask(["write", "flood %d" % i])
	until(bea, "whoever floods is told so", has.call("You write too fast. That line was not sent."))
	OS.delay_msec(200)
	ok(ash.see().lines.size() - before <= 6, "and is not heard", ash.see().lines.size() - before)


func _menus(ash: Console, bea: Console) -> void:
	for c: Console in [ash, bea]:
		c.ask(["screen", "pause"])
		ok(not c.see().paused, c.name + "'s menu does not stop the others")
		c.ask(["screen", ""])


func _saves(ash: Console, bea: Console) -> void:
	var d: Dictionary = bea.ask(["saved"])
	var s := bea.see()
	ok(d.rock != s.rock and d.rock != ash.see().rock, "a visit never writes the friend's hill over the guest's own")
	ok(d.pos.distance_to(s.pos) > 1.0, "nor their place")
	same(int(d.xp), s.xp, "but what was earned is kept")
	same(ash.ask(["saved"]).rock, ash.see().rock, "the host keeps the hill they dug together")


## The hills are drawn and solid round the host, and the goblins out there fight a guest all the same.
func _far_camp(ash: Console, bea: Console) -> void:
	var camp: Vector3 = ash.ask(["camp"])
	var out := func(d: Dictionary) -> Dictionary:
		var there := {}
		for n: int in d.foes:
			if d.foes[n].pos.distance_to(camp) < 20.0:
				there[n] = d.foes[n]
		return there
	same(bea.see().camp, CAMP_FOES, "a guest sees the host's camp and none beside it")
	bea.ask(["heal"])
	bea.ask(["stand", camp + Vector3(0, 0.5, 9), Vector3.FORWARD])
	var s := until(bea, "a guest far from the host finds goblins at the camp", func(d: Dictionary) -> bool: return out.call(d).size() >= 3)
	until(ash, "who wake and go for them", func(d: Dictionary) -> bool: return out.call(d).values().any(func(f: Dictionary) -> bool: return f.state != SliceFoe.IDLE and f.target == "Bea"))
	OS.delay_msec(1500)
	var h: Dictionary = out.call(ash.see())
	ok(h.size() >= 3 and h.values().all(func(f: Dictionary) -> bool: return absf(f.pos.y - camp.y) < 3.0), "and do not fall through hills that are not there for the host", [camp, h])
	var xp: int = bea.see().xp
	var n: int = h.keys()[0]
	ash.ask(["fell_foe", n])
	s = until(bea, "one falls for the guest as well", func(d: Dictionary) -> bool: return not d.foes.has(n))
	ok(s.xp > xp, "and pays", [xp, s.xp])
	bea.ask(["stand", Vector3(-1.5, 0.1, 20), Vector3.FORWARD])
	bea.ask(["heal"])
	ash.ask(["hasten"])
	until(bea, "it stands again behind them, and nobody stands there twice", func(d: Dictionary) -> bool: return d.foes.has(n) and d.camp == CAMP_FOES)


func _put_aside(ash: Console, bea: Console, cole: Console) -> void:
	var home: int = bea.ask(["saved"]).rock
	var seats := [bea.see().seat, cole.see().seat]
	ash.ask(["aside", true])
	until(bea, "the host's console goes to its home screen: the guest waits", func(d: Dictionary) -> bool: return d.state == Net.JOINING and d.visiting)
	same(bea.ask(["saved"]).rock, home, "their own hill still safe")
	var there := bea.see()
	var held: String = bea.ask(["take_up", "wpn_stone_pick"])
	bea.ask(["dig", 6, 4.0])
	bea.ask(["take_up", held]) # she has more than one weapon by now, so a swap would not bring this one back
	same([bea.see().rock, bea.see().bag], [there.rock, there.bag], "and the friend's gives nothing until they are back")
	ash.ask(["aside", false])
	for c: Console in [bea, cole]:
		until(c, c.name + " is back when the host is", func(d: Dictionary) -> bool: return d.state == Net.GUEST and d.arrived and d.friends.size() == 2, 30.0)
	same([bea.see().seat, cole.see().seat], seats, "each in their own seat, and nobody had to ask")
	bea.ask(["aside", true])
	until(ash, "a guest puts the game aside: they are gone", func(d: Dictionary) -> bool: return not d.friends.has("Bea"))
	bea.ask(["aside", false])
	until(ash, "and come back by themselves", func(d: Dictionary) -> bool: return d.friends.has("Bea") and who(d, "Bea").shown, 30.0)
	same([bea.ask(["saved"]).rock, bea.see().seat], [home, seats[0]], "their own hill still safe after all that, and their seat too")


func _network_blips(ash: Console, bea: Console, cole: Console) -> void:
	bea.ask(["blink"])
	until(bea, "a guest whose network blinks knows it", func(d: Dictionary) -> bool: return d.state == Net.JOINING)
	var s := until(bea, "and is back", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST, 20.0)
	same(s.roster.size(), 3, "once, not beside what the host still saw of them")
	ok(s.roster.has("Bea") and ash.see().roster.has("Bea"), "under their own name", s.roster)
	until(cole, "and the others see one of them", func(d: Dictionary) -> bool: return d.friends.size() == 2 and d.friends.has("Bea"))
	ash.ask(["screen", "pause"])
	ok(not ash.see().paused, "a menu does not stop a world with friends in it")
	ash.ask(["cut"])
	s = until(ash, "the host's network goes: nobody is left standing there", func(d: Dictionary) -> bool: return d.friends.is_empty() and d.roster == ["Ash"])
	ok(s.said.back().contains("opens again"), "and the host is told", s.said)
	ok(s.paused, "alone now, the menu stops the world")
	for c: Console in [bea, cole]:
		until(c, c.name + " is let in again without a hand on anything", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST and d.roster.size() == 3, 30.0)
	s = until(ash, "the host too sees them all", func(d: Dictionary) -> bool: return d.friends.size() == 2)
	ok(not s.paused, "and the world goes on", s.screen)
	ash.ask(["screen", ""])


func _turned_away(ash: Console, bea: Console) -> void:
	var more := start(["Dun", "Eve"])
	same(more[1].ask(["join_code", "ZZZZZZ"]), "", "a code that is nobody's is looked for") # which takes its time
	more[0].ask(["pretend", 99])
	more[0].ask(["join", "127.0.0.1"])
	var s := until(more[0], "another version is turned away", func(d: Dictionary) -> bool: return d.state == Net.ALONE and not d.said.is_empty())
	ok(s.said.back() == "Both consoles need the same version of the game.", "and told why", s.said)
	more[0].ask(["pretend", Net.PROTO])
	more[0].ask(["join", "127.0.0.1"])
	let_in(ash, "Dun")
	until(more[0], "a fourth comes in", func(d: Dictionary) -> bool: return d.arrived)
	s = until(more[1], "and given up", func(d: Dictionary) -> bool: return d.state == Net.ALONE and not d.said.is_empty())
	same(s.said.back(), "No world has that code.", "is said to be")
	more[1].ask(["stale"])
	more[1].ask(["join_code", ash.see().code]) # the world with this code, and not the last address
	s = until(more[1], "a fifth does not", func(d: Dictionary) -> bool: return d.state == Net.ALONE and d.said.size() > 1)
	same(ash.see().asking, [], "and the host is not asked for nothing")
	ok(s.said.back().contains("already has four"), "and is told why", s.said)
	ok(not s.visiting and s.group == LAND_FOES + 1, "and still stands in their own world")
	ash.ask(["away", ash.see().friends.Dun.id])
	s = until(more[0], "the host sends one away", func(d: Dictionary) -> bool: return d.state == Net.ALONE and not d.visiting)
	ok(s.said.back().contains("asked you to leave"), "who is told", s.said)
	ok(bea.see().roster.size() == 3, "the rest stay", bea.see().roster)
	more[0].ask(["join", "127.0.0.1"])
	until(ash, "whoever was sent away has to ask again", func(d: Dictionary) -> bool: return d.asking == ["Dun"])
	more[0].ask(["leave"])
	until(ash, "and is not asked for once they have gone", func(d: Dictionary) -> bool: return d.asking == [])


func _home_again(ash: Console, bea: Console) -> void:
	var kept: Dictionary = bea.ask(["saved"])
	var earned: int = bea.see().xp
	bea.ask(["die"])
	same(bea.see().hp, 0.0, "a guest falls, and leaves before they wake")
	bea.ask(["leave"])
	var s := until(bea, "home again", func(d: Dictionary) -> bool: return not d.visiting and d.state == Net.ALONE)
	same(s.rock, kept.rock, "to the hill they left")
	ok(s.pos.distance_to(kept.pos) < 0.5, "and the place", [s.pos, kept.pos])
	same(s.xp, earned, "with what they earned")
	ok(s.hp > 0.0, "and awake")
	OS.delay_msec(2700)
	ok(bea.see().pos.distance_to(kept.pos) < 0.5 and bea.ask(["saved"]).pos.distance_to(kept.pos) < 0.5, "there they stay", [bea.see().pos, kept.pos])
	s = until(bea, "with the camp full again", func(d: Dictionary) -> bool: return d.camp == CAMP_FOES)
	ok(s.friends.is_empty() and s.group == LAND_FOES + 1 and s.foes.values().all(func(f: Dictionary) -> bool: return not f.puppet), "and foes of their own", s.foes)
	until(ash, "the host sees them go", func(d: Dictionary) -> bool: return not d.friends.has("Bea") and d.shown.has("Bea left the world."))
	bea.ask(["screen", "pause"])
	ok(bea.see().paused, "alone, a menu stops the world as ever")
	bea.ask(["screen", ""])


func _other_way_round(ash: Console, bea: Console, cole: Console) -> void:
	print(ash.ask(["report"]))
	# the host vanishes without a word, as when the power goes
	OS.kill(ash.pid)
	_all.erase(ash)
	_sweep(ash.folder)
	until(cole, "a host that vanishes is noticed", func(d: Dictionary) -> bool: return d.state == Net.JOINING, 20.0)
	cole.ask(["last_try"])
	var s := until(cole, "and given up in the end", func(d: Dictionary) -> bool: return d.state == Net.ALONE and not d.visiting, 20.0)
	same(s.said.back(), "The host has gone. Your character is safe.", "home, with a word about it")
	until(cole, "among their own foes", func(d: Dictionary) -> bool: return d.group == LAND_FOES + 1)
	same(bea.ask(["open"]), "", "the other can open a world just as well")
	cole.ask(["look"])
	s = until(cole, "found again", func(d: Dictionary) -> bool: return d.worlds.size() == 1 and d.worlds[0].name == "Bea")
	cole.ask(["join", s.worlds[0].address])
	let_in(bea, "Cole")
	until(cole, "and joined", func(d: Dictionary) -> bool: return d.arrived and d.rock == bea.see().rock)
	cole.ask(["talk"])
	var code: String = bea.see().code
	bea.ask(["begin_again"])
	s = until(cole, "a new journey closes the world first", func(d: Dictionary) -> bool: return d.state == Net.ALONE and not d.visiting)
	same(s.said.back(), "The host has gone. Your character is safe.", "and says so")
	OS.delay_msec(300)
	ok(cole.see().speech.contains("The host has gone"), "for long enough to be read, whoever was speaking", cole.see().speech)
	ok(bea.see().xp == 0 and bea.see().state == Net.ALONE, "and begins", bea.see().xp)
	same([bea.see().foes.size(), bea.see().group], [LAND_FOES + 1, LAND_FOES + 1], "with every foe standing, once")
	bea.ask(["open"])
	ok(bea.see().code != code, "in a world with another code", code)
	cole.ask(["join", "127.0.0.1"])
	until(bea, "somebody waits at the door", func(d: Dictionary) -> bool: return d.asking == ["Cole"])
	bea.ask(["leave"])
	s = until(cole, "of a world that closes", func(d: Dictionary) -> bool: return d.state == Net.ALONE)
	same(s.said.back(), "The host has gone. Your character is safe.", "and is told so, not that nobody answered")
