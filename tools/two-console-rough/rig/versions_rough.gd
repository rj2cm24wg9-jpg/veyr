extends RoughBase
## Two different packages meet at the door, and the story of Hearthfen walked in company. With no arguments: a check of
## what was found wrong there and cured, in half a minute. The rest one part at a time:
##   part=old_joins   the old game knocks at a new world   part=new_joins   the new game knocks at an old world
##   part=installed   an old console gets the new package, with everything the old one left behind
##   part=missed      Cookie falls while the guest is off the network (how=cut) or has put the console aside (how=aside)
##   part=camp        the host has emptied the camp and stays there; the guest is sent there only now (wait=seconds)
##   part=ring        the host has Cookie behind them, the guest has not: what the guest's card says
##   part=people      where the villagers walk on both consoles
##   part=story       two journeys from the first step to the last in one world; order=host|guest|both|away|ahead|behind
## Other arguments: way=good|busy|poor (the network), rounds=n, old=<folder of the old game>

const OLD := "" ## give old=<folder of that game> for the parts that need it
const WAYS := {
	"good": {"delay": 2.0, "jitter": 3.0},
	"busy": {"delay": 6.0, "jitter": 15.0, "loss": 0.01, "hold": 120.0, "holds": 0.5},
	"poor": {"delay": 20.0, "jitter": 40.0, "loss": 0.04, "hold": 400.0, "holds": 0.3},
}

var _logs: Dictionary = {} ## name -> file
var _old_folder := OLD


func _init() -> void:
	rough_scene = "res://tests/rough/versions_rough.tscn"


func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if args.has("console"):
		var c: Node = load("res://tests/rough/versions_console.gd").new()
		add_child(c)
		c.begin(args)
		return
	super()


func _rough(args: Dictionary) -> void:
	_old_folder = args.get("old", OLD)
	var way: Dictionary = WAYS[args.get("way", "good")]
	for k: String in way:
		net.set(k, way[k])
	call("_" + str(args.get("part", "check")), args)
	_read_logs()


## One console more, of this game or of the old one. `folder`: what an earlier console left behind.
func launch(name_: String, old := false, more: Array = [], folder := "") -> Console:
	var c := Console.new()
	c.name = name_
	c.folder = folder if folder else "user://versions_%d_%s" % [OS.get_process_id(), name_]
	if folder == "":
		_sweep(c.folder)
	var log_file := ProjectSettings.globalize_path("user://versions_%d_%s_%d.log" % [OS.get_process_id(), name_, _logs.size()])
	_logs["%s%s %d" % [name_, " (old game)" if old else "", _logs.size()]] = log_file
	var args := ["--headless", "--log-file", log_file, "--path", _old_folder if old else ProjectSettings.globalize_path("res://"), "res://tests/net/net_tests.tscn" if old else rough_scene, "--",
		"console", "name=" + name_, "folder=" + c.folder, "port=%d" % _port, "find=%d" % (_port + 1), "line=%d" % _server.get_local_port()]
	args.append_array(more)
	c.pid = OS.create_process(OS.get_executable_path(), args, false)
	var end := Time.get_ticks_msec() + 60000
	while not _server.is_connection_available() and Time.get_ticks_msec() < end:
		OS.delay_msec(10)
	c.line = PacketPeerStream.new()
	c.line.input_buffer_max_size = 1 << 22
	c.line.output_buffer_max_size = 1 << 22
	c.line.stream_peer = _server.take_connection()
	_all.append(c)
	return c


## The console is switched off, and what it wrote stays.
func switch_off(c: Console) -> void:
	c.line.stream_peer.disconnect_from_host()
	var end := Time.get_ticks_msec() + 5000
	while OS.is_process_running(c.pid) and Time.get_ticks_msec() < end:
		OS.delay_msec(20)
	_all.erase(c)


## Every error line any console printed.
func _read_logs() -> void:
	OS.delay_msec(200)
	for who_: String in _logs:
		var text := FileAccess.get_file_as_string(_logs[who_])
		var bad := {}
		var rows := text.split("\n")
		for i in rows.size():
			if rows[i].contains("ERROR"):
				var it := rows[i].strip_edges() + (" | " + rows[i + 1].strip_edges() if i + 1 < rows.size() else "")
				bad[it] = int(bad.get(it, 0)) + 1
		for it: String in bad:
			print("LOG %s: %d x %s" % [who_, bad[it], it])
		if not rows.is_empty():
			DirAccess.remove_absolute(_logs[who_])


## Knocks, and tells what the player read and after how long.
func knock(c: Console, how: String, ask: Array) -> Dictionary:
	var had: int = c.see().said.size()
	var t := Time.get_ticks_msec()
	var wrong: String = c.ask(ask)
	var s := {}
	while Time.get_ticks_msec() - t < 90000:
		s = c.see()
		if s.state == Net.ALONE and (wrong or s.said.size() > had):
			break
		OS.delay_msec(10)
	var out := {"words": wrong if wrong else (s.said.back() if s.said.size() > had else ""), "ms": Time.get_ticks_msec() - t, "state": s.state, "visiting": s.visiting, "see": s}
	print("KNOCK %s %s: %d ms, reads \"%s\"" % [c.name, how, out.ms, out.words])
	return out


## The engine numbers a node's calls by the alphabet. Of all that a console with the old package says and hears, only the
## knock and the "no" matter, and they are understood as long as both keep the numbers they had there: a new call must come
## after "_refused" in the alphabet, or each side reads "No world answered" where the versions are to blame.
func _numbers() -> void:
	var calls: Array = (Net.get_script() as Script).get_rpc_config().keys().map(func(k: Variant) -> String: return str(k))
	calls.sort()
	same([calls.find("_hello"), calls.find("_refused")], [1, 4], "the knock and the refusal keep the numbers of the first package")


func _check(_args: Dictionary) -> void:
	_numbers()
	var real := DirAccess.dir_exists_absolute(_old_folder)
	var ash := launch("Ash")
	var bea := launch("Bea")
	var dun := launch("Dun", real)
	for c: Console in [ash, bea]:
		c.ask(["be", HOUR])
	if real:
		same(dun.ask(["open"]), "", "a world of the old package opens")
		var k := knock(bea, "by code", ["join_code", "ABCDEF"])
		ok(k.words.contains("same version") and k.ms < 9000, "a code typed beside it is answered with the versions", [k.words, k.ms])
		dun.ask(["leave"])
	else:
		print("the old game is not at %s: a new one that says it is old stands in for it" % _old_folder)
		dun.ask(["pretend", 1])
	same(ash.ask(["open"]), "", "a world of the new one opens")
	same(dun.ask(["look"]), OK, "the old one looks for it")
	var s := until(dun, "and finds it", func(d: Dictionary) -> bool: return d.worlds.values().size() == 1 if d.worlds is Dictionary else d.worlds.size() == 1)
	for how: Array in [["by the list", ["join", "%s:%d" % [s.worlds[0].address, s.worlds[0].port]]], ["by address", ["join", "127.0.0.1:%d" % door]]]:
		var had: int = ash.see().said.size()
		var k := knock(dun, how[0], how[1])
		ok(k.words.contains("same version") and k.ms < 6000 and not k.visiting, "it is told of the versions, " + how[0], [k.words, k.ms])
		var h := until(ash, "and so is the host, " + how[0], func(d: Dictionary) -> bool: return d.said.size() > had and d.said.back().contains("same version"))
		same([h.roster, h.asking, h.state], [["Ash"], [], Net.HOST], "in whose world nothing else changes")
	together(ash, bea)
	_fall(ash, bea, "aside", 1000, 3000)
	bea.ask(["unmeet"])
	_empty_ring(bea, "He waits in your own world")
	bea.ask(["leave"])
	until(bea, "home again", func(d: Dictionary) -> bool: return not d.visiting and d.state == Net.ALONE)
	until_book(bea, "there he stands, and the card and the mark say so", func(b: Dictionary) -> bool:
		return b.boss and b.card.where == "In the ring north of Hearthfen" and b.mark == b.ring)


func until_book(c: Console, what: String, met: Callable, patience := 5.0) -> Dictionary:
	var end := Time.get_ticks_msec() + int(patience * 1000.0)
	var b: Dictionary = c.ask(["book"])
	while not met.call(b) and Time.get_ticks_msec() < end:
		OS.delay_msec(50)
		b = c.ask(["book"])
	ok(met.call(b), what, [b.boss, b.card, b.mark])
	return b


func _old_joins(args: Dictionary) -> void:
	var ash := launch("Ash")
	var cole := launch("Cole")
	var dun := launch("Dun", true)
	together(ash, cole)
	ash.ask(["stand", Vector3(2, 0.1, 20), Vector3.FORWARD])
	cole.ask(["stand", Vector3(-1.5, 0.1, 20), Vector3.FORWARD])
	dun.ask(["swap"])
	dun.ask(["dig", 3, 4.0])
	dun.ask(["swap"])
	OS.delay_msec(500)
	var mine := dun.see()
	var before := ash.see()
	same(dun.ask(["look"]), OK, "the old game looks for worlds")
	var s := until(dun, "and finds the new one", func(d: Dictionary) -> bool: return d.worlds.size() == 1)
	print("LIST the old game reads: ", s.worlds)
	cole.ask(["tally"])
	ash.ask(["tally"])
	for i in int(args.get("rounds", "3")):
		dun.ask(["look"])
		s = until(dun, "finds it again", func(d: Dictionary) -> bool: return d.worlds.size() == 1)
		for how: Array in [["by the list", ["join", "%s:%d" % [s.worlds[0].address, s.worlds[0].port]]], ["by address", ["join", "127.0.0.1:%d" % door]]]:
			var k := knock(dun, how[0], how[1])
			ok(k.words.contains("same version") or k.words.contains("different versions"), "the old game is told of the versions, " + how[0], k.words)
			ok(k.ms < 6000, "within a few seconds, " + how[0], k.ms)
			ok(not k.visiting and k.see.rock == mine.rock and k.see.foes.size() == mine.foes.size() and k.see.bag == mine.bag, "and stands at home as before")
			OS.delay_msec(300)
			var h := ash.see()
			same([h.roster, h.asking, h.friends.size(), h.state], [["Ash", "Cole"], [], 1, Net.HOST], "the host has nobody new at the door or in the world")
			ok(h.said.size() > before.said.size() and h.said.back().contains("same version"), "and is told why nobody comes, " + how[0], h.said)
			before = h
	var g: Dictionary = cole.ask(["tally"])
	var h2: Dictionary = ash.ask(["tally"])
	print("THIRD console: longest wait for the heroes %s ms, for the foes %s ms; the host waited %s ms for them" % [g.gap.get(&"heroes"), g.gap.get(&"foes"), h2.gap.get(&"hero")])
	s = cole.see()
	same([s.state, s.roster, s.arrived, s.said], [Net.GUEST, ["Ash", "Cole"], true, []], "the one who was in already noticed nothing")


func _new_joins(args: Dictionary) -> void:
	var ash := launch("Ash", true)
	var cole := launch("Cole", true)
	var bea := launch("Bea")
	same(ash.ask(["open"]), "", "the old world opens")
	same(cole.ask(["join", "127.0.0.1:%d" % door]), "", "an old guest knocks")
	until(cole, "and is in", func(d: Dictionary) -> bool: return d.arrived, 30.0)
	bea.ask(["swap"])
	bea.ask(["dig", 3, 4.0])
	bea.ask(["swap"])
	OS.delay_msec(500)
	var mine := bea.see()
	same(bea.ask(["look"]), OK, "the new game looks for worlds")
	var s := until(bea, "and finds the old one", func(d: Dictionary) -> bool: return d.worlds.size() == 1)
	print("LIST the new game reads: ", s.worlds)
	for i in int(args.get("rounds", "3")):
		bea.ask(["look"])
		s = until(bea, "finds it again", func(d: Dictionary) -> bool: return d.worlds.size() == 1)
		for how: Array in [["by the list", ["join", "%s:%d" % [s.worlds[0].address, s.worlds[0].port]]], ["by address", ["join", "127.0.0.1:%d" % door]], ["by code", ["join_code", "ABCDEF"]]]:
			var k := knock(bea, how[0], how[1])
			ok(k.words.contains("same version") or k.words.contains("different versions"), "the new game is told of the versions, " + how[0], k.words)
			ok(k.ms < 6000 or how[0] == "by code" and k.ms < 9000, "within a few seconds, " + how[0], k.ms)
			ok(not k.visiting and k.see.rock == mine.rock and k.see.foes.size() == mine.foes.size() and k.see.bag == mine.bag, "and stands at home as before")
			OS.delay_msec(300)
			var h := ash.see()
			same([h.roster, h.friends.size(), h.state], [["Ash", "Cole"], 1, Net.HOST], "the old host has nobody new in the world")
	s = cole.see()
	same([s.state, s.roster, s.arrived, s.said], [Net.GUEST, ["Ash", "Cole"], true, []], "the one who was in already noticed nothing")


func _installed(args: Dictionary) -> void:
	var ash := launch("Ash")
	var dun := launch("Dun", true)
	same(ash.ask(["open"]), "", "the new world opens")
	# the old game has a journey of its own, and has been turned away
	dun.ask(["swap"])
	dun.ask(["dig", 5, 4.0])
	dun.ask(["swap"])
	var k := knock(dun, "with the old package", ["join", "127.0.0.1:%d" % door])
	dun.ask(["fell_foe", dun.see().foes.keys()[0]])
	var kept: Dictionary = dun.ask(["saved"])
	var was := dun.see()
	switch_off(dun)
	# the new package goes over it
	dun = launch("Dun", false, [], dun.folder)
	var s := dun.see()
	same([s.rock, s.xp], [was.rock, was.xp], "the journey of the old package goes on")
	same(dun.ask(["look"]), OK, "looks")
	until(dun, "finds the world", func(d: Dictionary) -> bool: return d.worlds.size() == 1)
	same(dun.ask(["join_code", ash.see().code]), "", "knocks with the code")
	let_in(ash, "Dun")
	s = until(dun, "and is in", func(d: Dictionary) -> bool: return d.arrived)
	same([s.rock, s.roster], [ash.see().rock, ["Ash", "Dun"]], "in the same world")
	dun.ask(["leave"])
	s = until(dun, "and home again", func(d: Dictionary) -> bool: return not d.visiting)
	same(s.rock, was.rock, "to the hill of the old package")
	# and the other way: the new package is taken off again
	switch_off(dun)
	dun = launch("Dun", true, [], dun.folder)
	s = dun.see()
	same([s.rock, s.xp], [was.rock, was.xp], "even back in the old package")
	switch_off(dun)
	for f: Console in [dun]:
		_sweep(f.folder)


# ------------------------------------------------------------------ the story in company

const FIRST := ["read", ["tanic"], ["gather", "mat_flint", 2], ["gather", "mat_wood", 1], "knife", ["tanic", "Show Tanic your knife"]]
const PENN := [["speak", "penn"], ["gather", "mat_fibre", 4], ["speak", "penn", "Give Old Penn the fibre"]]
const MARA := [["speak", "mara"], ["copper", 4], ["speak", "mara", "Give Mara the copper"]]
const BRIDGE := [["speak", "bramble"], ["reach", 82, 0], ["speak", "bramble"]]
const HEARTH := [["speak", "v3"], ["reach", -34, 62], ["reach", 22, 110], ["speak", "v3"]]
const CAMP := [["speak", "v2"], "camp", ["speak", "v2"]]
const COOKIE := [["fight", 5, 62, 90.0]]
const BELL := [["reach", -4.5, 0], ["beat", "digging", "An old digging", "lunch"], ["beat", "lid", "Search the wheel ruts", "lid"], ["beat", "wife", "Give her the lid", "home"],
	["beat", "wife", "Look up at the door", "hand"], ["beat", "wife", "The miner's wife", "bowl"]]


func _walk(c: Console, parts: Array) -> void:
	c.ask(["go", parts])


func _done(all: Array, patience := 200.0) -> void:
	var end := Time.get_ticks_msec() + int(patience * 1000.0)
	while Time.get_ticks_msec() < end:
		if all.all(func(c: Console) -> bool: return not c.ask(["book"]).busy):
			break
		OS.delay_msec(100)
	for c: Console in all:
		var b: Dictionary = c.ask(["book"])
		print("%s walked: %s" % [c.name, "; ".join(b.log)])
		ok(not b.busy and b.log.all(func(l: String) -> bool: return l.contains(" ok, ") or l.begins_with("found")), c.name + " could do every step", b.log.filter(func(l: String) -> bool: return not l.contains(" ok, ") and not l.begins_with("found")))


## What somebody has who did everything Hearthfen offers, whoever did it first.
func _whole(c: Console, what: String) -> Dictionary:
	var b: Dictionary = c.ask(["book"])
	var quests: Array = b.quests.keys().filter(func(q: String) -> bool: return b.quests[q].done)
	quests.sort()
	same(quests, ["q_bridge_timber", "q_first_hearth", "q_mara", "q_penn", "q_stilt_camp"], "%s, %s: every quest is answered" % [c.name, what])
	ok(b.marks.has("read") and b.marks.has("talked") and b.marks.has("ember"), "%s, %s: the ember" % [c.name, what], b.marks)
	same(b.flags, ["cookie"], "%s, %s: Cookie has fallen" % [c.name, what])
	same(b.crowns, 10 + 15 + 30 + 14 + 12 + 20 + 80, "%s, %s: every crown once" % [c.name, what])
	same([b.bag.get("wpn_cookie_blade", 0), b.bag.get("wpn_cookie_pick", 0), b.bag.get("key_cookie_core", 0)], [1, 1, 1], "%s, %s: what Cookie leaves, once" % [c.name, what])
	same(int(b.bag.get("cons_bandage", 0)) + int(b.owed.get("cons_bandage", 0)), 7, "%s, %s: every bandage" % [c.name, what])
	var beats: Array = b.sb.duplicate()
	beats.sort()
	same(beats, ["bell", "bowl", "hand", "home", "knocks", "lid", "lunch"], "%s, %s: The Second Bell" % [c.name, what])
	same((b.xp - 80 - 60 - 110 - 55 - 65 - 90 - 400) % 14, 0, "%s, %s: the experience is what it should be (%d, %s felled)" % [c.name, what, b.xp, b.kills])
	return b


func _story(args: Dictionary) -> void:
	var order := str(args.get("order", "both"))
	var ash := launch("Ash", false, ["fresh"])
	var bea := launch("Bea", false, ["fresh"])
	var early := FIRST + PENN + MARA + BRIDGE
	var late := HEARTH + CAMP + COOKIE + BELL
	var all := early + late
	# whoever is ahead has walked it all alone, which is also what the others are measured by
	var ahead: Console = {"ahead": bea, "behind": ash}.get(order)
	if ahead:
		ahead.ask(["weaken", true, 120.0])
		_walk(ahead, all)
		_done([ahead])
		_whole(ahead, "alone")
	together(ash, bea)
	match order:
		"host":
			ash.ask(["weaken", true, 120.0])
			_walk(ash, all)
			_done([ash])
			_walk(bea, all if args.has("strict") else FIRST + PENN + MARA + BRIDGE + HEARTH + CAMP + BELL)
			_done([bea])
		"guest":
			ash.ask(["weaken", true, 120.0])
			_walk(bea, all)
			_done([bea])
			_walk(ash, FIRST + PENN + MARA + BRIDGE + HEARTH + CAMP + BELL)
			_done([ash])
		"both":
			ash.ask(["weaken", true, 200.0])
			_walk(ash, all)
			_walk(bea, all)
			_done([ash, bea])
		"away":
			ash.ask(["weaken", true, 200.0])
			_walk(ash, early + [["wait", 25.0]] + late)
			_walk(bea, FIRST + PENN)
			_done([bea])
			bea.ask(["aside", true]) # the Xbox button: the game stands still
			OS.delay_msec(12000)
			bea.ask(["aside", false])
			until(bea, "back from being away", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST, 40.0)
			_walk(bea, MARA + BRIDGE + late)
			_done([ash, bea])
		"ahead":
			var was: Dictionary = bea.ask(["book"])
			ash.ask(["weaken", true, 200.0])
			_walk(ash, all)
			_walk(bea, [["wait", 25.0], ["fight", -42, 96], ["fight", 5, 62, 90.0]])
			_done([ash, bea])
			var now: Dictionary = bea.ask(["book"])
			same([now.crowns, now.flags, now.quests, now.sb, now.marks, now.bag, now.owed], [was.crowns, was.flags, was.quests, was.sb, was.marks, was.bag, was.owed], "who had it all has nothing twice")
			print("BEA earned %d XP by helping" % (now.xp - was.xp))
		"behind":
			var was: Dictionary = ash.ask(["book"])
			_walk(bea, early + HEARTH + CAMP + [["reach", 5, 62], ["wait", 2.0]])
			_done([bea])
			var b: Dictionary = bea.ask(["book"])
			print("BEA, whose friend has Cookie behind them: boss there %s, card %s, mark %s, ring %s" % [b.boss, b.card, b.mark, b.ring])
			var now: Dictionary = ash.ask(["book"])
			same([now.crowns, now.flags, now.quests, now.sb, now.marks, now.bag, now.owed], [was.crowns, was.flags, was.quests, was.sb, was.marks, was.bag, was.owed], "who had it all has nothing twice")
	var a := _whole(ash, "together")
	print("ASH ", a)
	if order != "behind":
		var b := _whole(bea, "together")
		print("BEA ", b)
	bea.ask(["leave"])
	until(bea, "home again", func(d: Dictionary) -> bool: return not d.visiting and d.state == Net.ALONE)
	OS.delay_msec(500)
	if order == "behind":
		var b: Dictionary = bea.ask(["book"])
		ok(b.boss, "Cookie waits for them at home")
		bea.ask(["weaken", true, 120.0])
		_walk(bea, COOKIE + BELL)
		_done([bea])
	var h := _whole(bea, "at home")
	same([h.boss, h.foes >= 3], [false, true], "no second Cookie there, but goblins of their own")
	print("BEA at home: card ", h.card, " mark ", h.mark)
	# switched off and on
	for c: Console in [ash, bea]:
		c.ask(["kept"])
		switch_off(c)
	for c: Console in [launch("Ash", false, [], ash.folder), launch("Bea", false, [], bea.folder)]:
		_whole(c, "after a restart")


## A journey past its first steps, as it would stand after an hour: level 3, Cookie still to come.
const HOUR := {"xp": 300, "crowns": 40, "flags": [], "sb": ["knocks"], "marks": ["read", "talked", "ember"]}


## Cookie falls while the guest who fought him is off the network, or has put the console aside.
func _missed(args: Dictionary) -> void:
	var ash := launch("Ash")
	var bea := launch("Bea")
	for c: Console in [ash, bea]:
		c.ask(["be", HOUR])
	together(ash, bea)
	_fall(ash, bea, str(args.get("how", "cut")), int(args.get("first", "1000")), int(args.get("gone", "12000")))


## `first` ms after the guest is gone the host fells Cookie; after `gone` ms the guest can come back.
func _fall(ash: Console, bea: Console, how: String, first: int, gone: int) -> void:
	var ring: Vector3 = bea.ask(["book"]).ring
	ash.ask(["stand", ring + Vector3(2.4, 0.3, 0), Vector3.LEFT])
	bea.ask(["stand", ring + Vector3(-2.4, 0.3, 0), Vector3.RIGHT])
	var here := func(d: Dictionary) -> Array: return d.foes.values().filter(func(f: Dictionary) -> bool: return f.kind == "cookie")
	until(bea, "Cookie stands there for both", func(d: Dictionary) -> bool: return here.call(d).size() == 1)
	bea.ask(["go", [["fight", 5, 62, 30.0]]])
	until(ash, "the guest strikes him", func(d: Dictionary) -> bool: return here.call(d).size() == 1 and here.call(d)[0].hp < here.call(d)[0].max, 20.0)
	var t := Time.get_ticks_msec()
	if how == "aside":
		bea.ask(["aside", true])
	else:
		net.cut = true
	OS.delay_msec(first)
	ash.ask(["weaken", true, 1.0])
	ash.ask(["go", [["fight", 5, 62, 6.0]]])
	until(ash, "the host fells him", func(d: Dictionary) -> bool: return d.flags.has("cookie"))
	print("Cookie fell %.1f s after the guest was gone" % ((Time.get_ticks_msec() - t) / 1000.0))
	OS.delay_msec(maxi(0, gone - (Time.get_ticks_msec() - t)))
	if how == "aside":
		bea.ask(["aside", false])
	net.cut = false
	var s := until(bea, "the guest is back in", func(d: Dictionary) -> bool: return d.state == Net.GUEST and d.arrived and not d.friends.is_empty() and ash.see().friends.size() == 1, 60.0)
	var b := until_book(bea, "who fought him has him behind them too", func(x: Dictionary) -> bool: return x.flags == ["cookie"], 20.0)
	print("BEA read ", s.said, "; has flags ", b.flags, ", bag ", b.bag, ", card ", b.card, ", boss there ", b.boss)
	for c: Console in [ash, bea]:
		b = c.ask(["book"])
		same([b.bag.get("wpn_cookie_blade", 0), b.xp >= HOUR.xp + 400, b.crowns], [1, true, HOUR.crowns + 80], "and %s has their share once" % c.name)


## The host has emptied the camp and stays; the guest is sent there by Edda only now.
func _camp(args: Dictionary) -> void:
	var ash := launch("Ash")
	var bea := launch("Bea")
	for c: Console in [ash, bea]:
		c.ask(["be", HOUR])
	together(ash, bea)
	_walk(ash, [["reach", -42, 96], ["fight", -42, 96]])
	_done([ash])
	_walk(bea, [["speak", "v2"], ["reach", -42, 96]])
	_done([bea])
	var t := Time.get_ticks_msec()
	var patience := int(args.get("wait", "20"))
	var full := false
	while not full and Time.get_ticks_msec() - t < patience * 1000:
		full = bea.see().foes.values().any(func(f: Dictionary) -> bool: return f.pos.distance_to(bea.see().pos) < 25.0)
		OS.delay_msec(500)
	var b: Dictionary = bea.ask(["book"])
	print("BEA at the camp after %.0f s: goblins there %s, card %s" % [(Time.get_ticks_msec() - t) / 1000.0, full, b.card])
	_walk(ash, [["reach", 0, 0]])
	OS.delay_msec(4000)
	print("the host is back in the village, the guest stays: camp ", ash.see().camp)
	_walk(bea, [["reach", 0, 0]])
	OS.delay_msec(3000)
	print("both in the village: camp ", ash.see().camp)


## Do both see the same villager in the same place?
func _people(_args: Dictionary) -> void:
	var ash := launch("Ash")
	OS.delay_msec(7000)
	var bea := launch("Bea")
	together(ash, bea)
	for i in 5:
		var a: Dictionary = ash.ask(["people"])
		var b: Dictionary = bea.ask(["people"])
		print("PEOPLE apart by: ", ", ".join(a.keys().map(func(id: String) -> String: return "%s %.1f m" % [id, a[id].distance_to(b[id])])))
		OS.delay_msec(4000)


## The host has beaten Cookie, the guest has not: where does the guest's card send them?
func _ring(_args: Dictionary) -> void:
	var ash := launch("Ash")
	var bea := launch("Bea")
	var done := HOUR.duplicate()
	done.flags = ["cookie"]
	ash.ask(["be", done])
	bea.ask(["be", HOUR])
	var at_home := func(b: Dictionary) -> bool: return b.boss and b.card.title == "Answer Cookie" and b.card.where == "In the ring north of Hearthfen" and b.mark == b.ring
	until_book(bea, "at home Cookie stands in his ring, and the card says so", at_home)
	together(ash, bea)
	_empty_ring(bea, "He waits in your own world")
	bea.ask(["leave"])
	until(bea, "home again", func(d: Dictionary) -> bool: return not d.visiting and d.state == Net.ALONE)
	until_book(bea, "and there he stands at home, for the taking", at_home)


func _empty_ring(bea: Console, where: String) -> void:
	var b := until_book(bea, "no card sends anybody to a ring where nobody stands", func(x: Dictionary) -> bool: return not x.boss and x.card.where == where and x.mark == null)
	print("BEA in the friend's world: boss there %s, card %s, mark %s, ring %s" % [b.boss, b.card, b.mark, b.ring])


## One console has the next package, the other still 0.2.18.0: both say the same number, so they let each other in.
## host=new|old. Do they see the same foes, the same rock, and pay the same?
func _mixed(args: Dictionary) -> void:
	var old_host := str(args.get("host", "new")) == "old"
	var ash := launch("Ash", old_host)
	var bea := launch("Bea", not old_host)
	together(ash, bea)
	OS.delay_msec(600)
	var alike := func(why: String) -> void:
		OS.delay_msec(700)
		var a := ash.see()
		var b := bea.see()
		same([b.foes.keys().size(), b.rock, b.friends.size(), a.friends.size()], [a.foes.keys().size(), a.rock, 1, 1], why + ": the same foes, the same rock, one friend each")
	alike.call("as they come in")
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	for c: Console in [ash, bea]:
		c.ask(["swap"])
		c.ask(["stand", hill + Vector3(12.5, 0.2, 1.0 if c == ash else 4.0), Vector3.LEFT])
	OS.delay_msec(300)
	for i in 3:
		ash.ask(["dig", 3, 1.0])
		bea.ask(["dig", 3, 4.0])
		alike.call("dug together, round %d" % (i + 1))
	for c: Console in [ash, bea]:
		c.ask(["swap"])
	# a goblin, struck by the guest
	var foes: Dictionary = ash.see().foes
	var goblin := 0
	for n: int in foes:
		if foes[n].kind == "goblin" and goblin == 0:
			goblin = n
	var had := [ash.see().xp, bea.see().xp]
	bea.ask(["heal"])
	bea.ask(["stand", foes[goblin].pos + Vector3(0, 0.1, 1.5), Vector3.FORWARD])
	OS.delay_msec(300)
	bea.ask(["strike"])
	until(ash, "the guest's blow counts", func(d: Dictionary) -> bool: return not d.foes.has(goblin) or d.foes[goblin].hp < foes[goblin].max, 4.0)
	ash.ask(["fell_foe", goblin])
	OS.delay_msec(900)
	same([ash.see().xp - had[0], bea.see().xp - had[1]], [14, 14], "and pays both alike")
	alike.call("after the goblin")
	same(ash.ask(["write", "Hello from here"]), "", "a line")
	until(bea, "is read there", func(d: Dictionary) -> bool: return str(d.lines).contains("Hello from here"), 4.0)
	bea.ask(["aside", true])
	OS.delay_msec(1500)
	bea.ask(["aside", false])
	until(bea, "the guest comes back by themselves", func(d: Dictionary) -> bool: return d.state == Net.GUEST and d.arrived and d.friends.size() == 1, 20.0)
	alike.call("after a pause")
	ash.ask(["leave"])
	until(bea, "and is told that the world is closed", func(d: Dictionary) -> bool: return d.state == Net.ALONE and not d.visiting, 8.0)
	print("BEA read ", bea.see().said)


## The way out for tonight: whoever still has Cookie before them opens the world, and the friend who has beaten him already helps.
func _turn(_args: Dictionary) -> void:
	var ash := launch("Ash")
	var bea := launch("Bea")
	var done := HOUR.duplicate()
	done.flags = ["cookie"]
	ash.ask(["be", done])
	bea.ask(["be", HOUR])
	ash.ask(["give", "wpn_cookie_blade", 1])
	together(bea, ash)
	var ring: Vector3 = bea.ask(["book"]).ring
	until(ash, "Cookie stands there for the friend too", func(d: Dictionary) -> bool: return d.foes.values().any(func(f: Dictionary) -> bool: return f.kind == "cookie"))
	for c: Console in [ash, bea]:
		c.ask(["stand", ring + Vector3(2.4 if c == ash else -2.4, 0.3, 0), Vector3.LEFT])
		c.ask(["go", [["fight", 5, 62, 60.0]]])
	OS.delay_msec(3000)
	bea.ask(["weaken", true, 4.0])
	_done([ash, bea], 70.0)
	var b := until_book(bea, "who had him before them has him behind them", func(x: Dictionary) -> bool: return x.flags == ["cookie"], 10.0)
	same([b.bag.get("wpn_cookie_blade", 0), b.xp >= HOUR.xp + 400, b.crowns], [1, true, HOUR.crowns + 80], "and Bea has their share once")
	b = ash.ask(["book"])
	same([b.bag.get("wpn_cookie_blade", 0), b.crowns], [1, HOUR.crowns], "and Ash, who had it already, nothing twice")
	print("ASH xp ", b.xp, " of ", HOUR.xp)


# ------------------------------------------------------------------ reviewer "world"

func _pair() -> Array[Console]:
	var out: Array[Console] = [launch("Ash"), launch("Bea")]
	for c: Console in out:
		c.ask(["be", HOUR])
	return out


func _fell_alone(ash: Console) -> void:
	var ring: Vector3 = ash.ask(["book"]).ring
	ash.ask(["stand", ring + Vector3(2.4, 0.3, 0), Vector3.LEFT])
	OS.delay_msec(300)
	ash.ask(["weaken", true, 1.0])
	ash.ask(["go", [["fight", 5, 62, 6.0]]])
	until(ash, "the host fells him", func(d: Dictionary) -> bool: return d.flags.has("cookie"), 12.0)


func _tell(c: Console, what: String) -> Dictionary:
	var b: Dictionary = c.ask(["book"])
	print("WORLD %s: %s has flags %s, crowns %d, xp %d, kills %s, blade %d, [bosses up, fallen] %s, card %s, reads %s" % [what, c.name, b.flags, b.crowns, b.xp, b.kills, b.bag.get("wpn_cookie_blade", 0), c.ask(["bosses"]), b.card, c.see().said])
	return b


## The guest stays in the village, never sees Cookie, and goes home of their own will. The host fells him alone. The guest comes again.
func _purpose(args: Dictionary) -> void:
	var c := _pair()
	together(c[0], c[1])
	OS.delay_msec(1500)
	c[1].ask(["leave"])
	until(c[0], "the guest has gone home", func(d: Dictionary) -> bool: return d.friends.is_empty())
	OS.delay_msec(int(args.get("first", "4000")))
	_fell_alone(c[0])
	OS.delay_msec(int(args.get("then", "4000")))
	together(c[0], c[1])
	OS.delay_msec(3000)
	_tell(c[1], "went home before the fight and never saw him")
	c[1].ask(["leave"])
	until(c[1], "home again", func(d: Dictionary) -> bool: return not d.visiting and d.state == Net.ALONE)
	OS.delay_msec(500)
	var b := _tell(c[1], "at home")
	print("WORLD: does Cookie still wait for them at home? ", b.boss)
	same(b.flags, [], "nobody is paid for a fight they left before it began")


## Three consoles, two of them with the name every console starts with. The one who fought is cut off; the other comes in after the fight.
func _names(_args: Dictionary) -> void:
	var c := _pair()
	var ash := c[0]
	var bea := c[1]
	var cole := launch("Cole")
	cole.ask(["be", HOUR])
	bea.ask(["called", "Wanderer"])
	cole.ask(["called", "Wanderer"])
	ash.ask(["open"])
	bea.ask(["join", "127.0.0.1:%d" % door])
	let_in(ash, "Wanderer")
	until(bea, "the fighter is in", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST, 30.0)
	var ring: Vector3 = bea.ask(["book"]).ring
	bea.ask(["stand", ring + Vector3(-2.4, 0.3, 0), Vector3.RIGHT])
	bea.ask(["go", [["fight", 5, 62, 30.0]]])
	until(ash, "the guest strikes him", func(d: Dictionary) -> bool: return d.foes.values().any(func(f: Dictionary) -> bool: return f.kind == "cookie" and f.hp < f.max), 20.0)
	net.cut = true
	OS.delay_msec(1000)
	_fell_alone(ash)
	until(ash, "the host has noticed that they are gone", func(d: Dictionary) -> bool: return d.friends.is_empty(), 20.0)
	cole.ask(["join", "127.0.0.1"])
	let_in(ash, "Wanderer")
	until(cole, "somebody else comes in", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST, 20.0)
	net.cut = false
	until(bea, "the fighter is back", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST and d.friends.size() == 2, 40.0)
	OS.delay_msec(4000)
	print("WORLD roster ", ash.see().roster)
	var f := _tell(bea, "fought, was cut off")
	var l := _tell(cole, "came in after the fight")
	same([f.flags, l.flags], [["cookie"], []], "the fighter is paid, the latecomer is not")


## Heard the fall, has the reward, and only then puts the console aside.
func _again(args: Dictionary) -> void:
	var c := _pair()
	together(c[0], c[1])
	var ring: Vector3 = c[1].ask(["book"]).ring
	c[1].ask(["stand", ring + Vector3(-2.4, 0.3, 0), Vector3.RIGHT])
	_fell_alone(c[0])
	until(c[1], "the guest is paid", func(d: Dictionary) -> bool: return d.flags.has("cookie"))
	OS.delay_msec(int(args.get("after", "4000")))
	var was := _tell(c[1], "before going aside")
	var seen: Array = c[1].ask(["bosses"])
	c[1].ask(["aside", true])
	OS.delay_msec(int(args.get("gone", "8000")))
	c[1].ask(["aside", false])
	until(c[1], "back in", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST and not d.friends.is_empty(), 40.0)
	OS.delay_msec(700)
	print("WORLD the line on the screen: \"%s\"" % c[1].see().speech)
	OS.delay_msec(3000)
	var now := _tell(c[1], "after coming back")
	same([now.crowns, now.xp, now.bag.get("wpn_cookie_blade", 0)], [was.crowns, was.xp, was.bag.get("wpn_cookie_blade", 0)], "nothing is paid twice")
	same(c[1].ask(["bosses"]), seen, "and Cookie does not stand up and fall again before them")


## The camp and who stands in it. far=metres from its middle; the host is alone when it is emptied, long ago; then a friend comes in.
func _camp_friend(args: Dictionary) -> void:
	var c := _pair()
	var ash := c[0]
	_walk(ash, [["reach", -42, 96], ["fight", -42, 96]])
	_done([ash])
	var far := float(args.get("far", "0"))
	print("WORLD the host stands %.1f m from the middle of the emptied camp" % ash.ask(["beside_camp", far]))
	ash.ask(["heal"])
	ash.ask(["age_camp", 200.0])
	OS.delay_msec(1500)
	print("WORLD alone, 200 s after the camp was emptied: ", ash.ask(["camp_now"]))
	ash.ask(["screen", "together"])
	together(ash, c[1])
	_watch(ash, "a friend comes in", 6.0)


## In company: the camp is emptied, the host stands far=metres from its middle with the menu open, and the time runs out.
func _camp_wait(args: Dictionary) -> void:
	var c := _pair()
	var ash := c[0]
	together(ash, c[1])
	_walk(ash, [["reach", -42, 96], ["fight", -42, 96]])
	_done([ash])
	print("WORLD the host stands %.1f m from the middle of the emptied camp" % ash.ask(["beside_camp", float(args.get("far", "0"))]))
	ash.ask(["heal"])
	ash.ask(["screen", "pause"])
	ash.ask(["age_camp", 140.0])
	_watch(ash, "the menu is open", 14.0)


func _watch(ash: Console, what: String, seconds: float) -> void:
	var t := Time.get_ticks_msec()
	var s: Dictionary = ash.ask(["camp_now"])
	while s.n == 0 and Time.get_ticks_msec() - t < seconds * 1000.0:
		OS.delay_msec(20)
		s = ash.ask(["camp_now"])
	print("WORLD %s: after %.1f s %s" % [what, (Time.get_ticks_msec() - t) / 1000.0, s])
	ok(s.foes.all(func(f: Array) -> bool: return f[2] > 45.0), "no foe comes up within 45 m of a hero, as in the web game", s.foes)
	if s.n:
		OS.delay_msec(6000)
		print("WORLD 6 s later: ", ash.ask(["camp_now"]))


## One goblin has fallen, two are hurt, and the fight is still on when the time runs out.
func _camp_fight(args: Dictionary) -> void:
	var c := _pair()
	var ash := c[0]
	together(ash, c[1])
	ash.ask(["beside_camp", float(args.get("far", "0"))])
	OS.delay_msec(1500)
	var s: Dictionary = ash.ask(["camp_now"])
	print("WORLD the camp ", s)
	ash.ask(["fell_foe", s.foes[0][0]])
	ash.ask(["weaken", false, 4.0])
	OS.delay_msec(400)
	var was: Dictionary = ash.ask(["camp_now"])
	print("WORLD one felled, two hurt ", was)
	ash.ask(["age_camp", 149.0])
	OS.delay_msec(2500)
	var now: Dictionary = ash.ask(["camp_now"])
	print("WORLD 150 s after the first fell ", now)
	var hurt: Array = was.foes.map(func(f: Array) -> int: return f[0])
	ok(hurt.all(func(n: int) -> bool: return now.foes.any(func(f: Array) -> bool: return f[0] == n)), "the two we are fighting are still there", now.foes)


func _fighting(c: Array[Console]) -> void:
	together(c[0], c[1])
	var ring: Vector3 = c[1].ask(["book"]).ring
	c[1].ask(["stand", ring + Vector3(-2.4, 0.3, 0), Vector3.RIGHT])
	c[1].ask(["go", [["fight", 5, 62, 30.0]]])
	until(c[0], "the guest strikes him", func(d: Dictionary) -> bool: return d.foes.values().any(func(f: Dictionary) -> bool: return f.kind == "cookie" and f.hp < f.max), 20.0)


## It is the host's own network that goes away under the fight; the host's door opens again by itself.
func _hostnet(_args: Dictionary) -> void:
	var c := _pair()
	_fighting(c)
	c[0].ask(["cut"])
	OS.delay_msec(300)
	_fell_alone(c[0])
	until(c[1], "back in", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST and not d.friends.is_empty() and not c[0].see().friends.is_empty(), 60.0)
	OS.delay_msec(3000)
	same(_tell(c[1], "fought, the host's network went").flags, ["cookie"], "who fought him has him behind them")


## The host closes the world after the fall and opens it again. wait=ms between the fall and the closing.
func _reopen(args: Dictionary) -> void:
	var c := _pair()
	_fighting(c)
	net.cut = true
	OS.delay_msec(500)
	_fell_alone(c[0])
	OS.delay_msec(int(args.get("wait", "500")))
	print("WORLD the host closes; it still sees ", c[0].see().friends.keys())
	c[0].ask(["leave"])
	OS.delay_msec(1500)
	same(c[0].ask(["open"]), "", "and opens again")
	net.cut = false
	var end := Time.get_ticks_msec() + 45000
	while Time.get_ticks_msec() < end:
		var s := c[0].see()
		if not s.asking.is_empty():
			c[0].ask(["allow", true])
		var b := c[1].see()
		if b.arrived and b.state == Net.GUEST and not c[0].see().friends.is_empty():
			break
		if b.state == Net.ALONE: # sent home: they knock again by hand
			c[1].ask(["join", "127.0.0.1:%d" % door])
		OS.delay_msec(300)
	OS.delay_msec(3000)
	same(_tell(c[1], "fought, the host closed and opened again").flags, ["cookie"], "who fought him has him behind them")


## The guest puts the console aside in the fight and comes back after gone=ms, longer than the minute.
func _late(args: Dictionary) -> void:
	var c := _pair()
	_fighting(c)
	c[1].ask(["aside", true])
	OS.delay_msec(500)
	_fell_alone(c[0])
	OS.delay_msec(int(args.get("gone", "61500")))
	c[1].ask(["aside", false])
	var end := Time.get_ticks_msec() + 15000
	while Time.get_ticks_msec() < end:
		if not c[0].see().asking.is_empty():
			c[0].ask(["allow", true])
		var b := c[1].see()
		if b.arrived and b.state == Net.GUEST and not b.friends.is_empty():
			break
		if b.state == Net.ALONE:
			c[1].ask(["join", "127.0.0.1:%d" % door])
		OS.delay_msec(300)
	OS.delay_msec(2500)
	same(_tell(c[1], "fought, was away for more than a minute").flags, ["cookie"], "who fought him has him behind them")


## The guest is in the world, but stands in the village 62 m off the whole time and never sees Cookie.
func _village(_args: Dictionary) -> void:
	var c := _pair()
	together(c[0], c[1])
	print("WORLD the guest stands %.0f m from the ring" % c[1].see().pos.distance_to(c[1].ask(["book"]).ring))
	_fell_alone(c[0])
	OS.delay_msec(1500)
	print("WORLD the guest stands %.0f m from the ring" % c[1].see().pos.distance_to(c[1].ask(["book"]).ring))
	_tell(c[1], "stood in the village")
	c[1].ask(["leave"])
	until(c[1], "home again", func(d: Dictionary) -> bool: return not d.visiting and d.state == Net.ALONE)
	OS.delay_msec(500)
	print("WORLD does Cookie still wait for them at home? ", _tell(c[1], "at home").boss)
