extends "res://tests/net/net_tests.gd"
## Whole games on consoles that have a network of their own: two in one home, or one in each of two homes behind two routers,
## with a line as bad as you like. It shows what net_tests.gd cannot, because there every console is 127.0.0.1.
##
##   sudo -E native-godot/tests/net/lab/lab.sh [CASE...]        every case, or these; what the consoles printed is kept
##
## Each case says what two players should be able to count on, so a FAIL here is a finding and not a broken test. It needs Linux
## and root for the pretend homes (homes.sh), takes minutes, and is therefore no part of tests/run.sh. Nothing leaves the
## machine. What it cannot show: a console's own firewall, its sleep, its Wi-Fi, and how it feels in the hand.

const HOST_AT := "192.168.1.20"
const GUEST_AT := "192.168.1.21"
const OUTSIDE := "11.0.0.2" ## the host's home as the other home sees it
## From the hill's middle to its foot, on the ground. A little nearer is inside the hill, and that is hollow: whoever is put
## there falls through the land and wakes in the village.
const FOOT := Vector3(14.2, 0.6, 0)
const CASES := ["home", "deaf", "apart", "silence", "cable", "moved", "crash", "far", "forward", "strangers", "line", "tunnel", "homestead", "seams", "bosses", "fights", "rescue", "dug", "long"]

class Far:
	extends Console
	var where := ""
	var log := ""
	var gone := false

	func ask(what: Array) -> Variant:
		line.put_var(what)
		var end := Time.get_ticks_msec() + 30000
		while Time.get_ticks_msec() < end:
			(line.stream_peer as StreamPeerSocket).poll()
			if line.get_available_packet_count() > 0:
				return line.get_var()
			OS.delay_msec(2)
		push_error("%s does not answer %s" % [name, what])
		return null

var _case := ""
var _part := "" ## before the names of the logs, where a case plays more than one game
var _state := "" ## where homes.sh keeps its things
var _name := "vh" ## and what its networks begin with
var _out := ""
var _kept := PackedStringArray() ## what goes into results.txt
var _seconds := 600.0


func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if args.has("console"):
		var c: Node = (load("res://tests/net/lab/lab_console.gd") as GDScript).new()
		add_child(c)
		c.begin(args)
		return
	_state = args.state
	_out = args.out
	_seconds = float(args.get("seconds", _seconds))
	OS.set_environment("HOMES_STATE", _state)
	if OS.has_environment("HOMES_NAME"):
		_name = OS.get_environment("HOMES_NAME")
	var some := (CASES + ["patience"]).filter(func(c: String) -> bool: return args.has(c))
	for c: String in some if some else CASES:
		_case = c
		DirAccess.make_dir_recursive_absolute(_out.path_join(c))
		tell("\n== %s" % c)
		var t := Time.get_ticks_msec()
		_part = ""
		call("_" + c)
		_send_home()
		tell("   (%d s)" % ((Time.get_ticks_msec() - t) / 1000))
	_run("down")
	tell("RESULT %s: %d checks, %d failed" % ["FAIL" if _failed else "PASS", _checks, _failed])
	get_tree().quit(1 if _failed else 0)


func tell(what: String) -> void:
	print(what)
	var f := FileAccess.open(_out.path_join("results.txt"), FileAccess.READ_WRITE if FileAccess.file_exists(_out.path_join("results.txt")) else FileAccess.WRITE)
	f.seek_end()
	f.store_line(what)


func ok(good: bool, what: String, seen: Variant = "") -> void:
	_checks += 1
	if not good:
		_failed += 1
	tell("%s %s%s" % ["  ok  " if good else "  FAIL", what, "" if good else "   " + str(seen).left(600)])


# ------------------------------------------------------------------ the homes

func _run(command: String, more := PackedStringArray()) -> String:
	var said := []
	var args := PackedStringArray([ProjectSettings.globalize_path("res://tests/net/lab/homes.sh"), command])
	args.append_array(more)
	if OS.execute("bash", args, said, true) != 0:
		push_error("homes.sh %s: %s" % [command, said])
	return "".join(said)


func homes(options: Array) -> void:
	_send_home()
	for d in ["a", "a2", "b", "b2"]:
		OS.execute("rm", ["-rf", _state.path_join("disk_" + d)])
	_run("up", PackedStringArray(options))


func _ip(args: Array) -> void:
	var said := []
	if OS.execute("ip", args, said, true) != 0:
		push_error("ip %s: %s" % [args, said])


## The console's place on its home's switch: "a" is port1, "a2" port2.
func _port_of(where: String) -> Array:
	return [_name + "_r" + where.left(1), "port" + ("2" if where.length() > 1 else "1")]


## Everything to and from a console vanishes, and nobody is told: a bad moment of the Wi-Fi.
func hush(c: Console, on: bool) -> void:
	var p := _port_of(c.where)
	OS.execute("bridge", ["-n", p[0], "link", "set", "dev", p[1], "state", "0" if on else "3"])


## The cable is pulled: the console loses its address with it, as a real one does.
func pull(c: Console) -> void:
	_ip(["-n", _name + "_" + c.where, "link", "set", "eth0", "down"])
	_ip(["-n", _name + "_" + c.where, "addr", "flush", "dev", "eth0"])


func plug(c: Console, address: String) -> void:
	_ip(["-n", _name + "_" + c.where, "addr", "add", address + "/24", "dev", "eth0"])
	_ip(["-n", _name + "_" + c.where, "link", "set", "eth0", "up"])
	_ip(["-n", _name + "_" + c.where, "route", "add", "default", "via", "192.168.1.1"])


## Bytes a console has sent and received so far.
func traffic(c: Console) -> Vector2:
	var said := []
	OS.execute("ip", ["netns", "exec", _name + "_" + c.where, "cat", "/proc/net/dev"], said)
	for l: String in "".join(said).split("\n"):
		if l.strip_edges().begins_with("eth0:"):
			var n := l.get_slice(":", 1).split(" ", false)
			return Vector2(float(n[8]), float(n[0]))
	return Vector2.ZERO


# ------------------------------------------------------------------ the consoles

## Starts the game on a console. `again`: the same console with the same saves, after its game has ended.
func bring(name_: String, where: String, again := false) -> Console:
	var c := Far.new()
	c.name = name_
	c.where = where
	c.log = _out.path_join(_case).path_join("%s%s.log" % [_part, name_])
	c.folder = "user://lab_" + name_
	var path := _state.path_join(name_ + ".sock")
	DirAccess.remove_absolute(path)
	var server := UDSServer.new()
	server.listen(path)
	if not again:
		DirAccess.remove_absolute(c.log)
	c.pid = OS.create_process("/bin/sh", ["-c", "exec \"$@\" >> '%s' 2>&1" % c.log, "sh",
		"bash", ProjectSettings.globalize_path("res://tests/net/lab/homes.sh"), "run", where,
		OS.get_executable_path(), "--headless", "--path", ProjectSettings.globalize_path("res://"), "res://tests/net/lab/lab.tscn", "--",
		"console", "name=" + name_, "folder=" + c.folder, "port=%d" % Net.PORT, "find=%d" % Net.FIND_PORT, "path=" + path])
	var end := Time.get_ticks_msec() + 60000
	while not server.is_connection_available() and Time.get_ticks_msec() < end:
		OS.delay_msec(10)
	c.line = PacketPeerStream.new()
	c.line.input_buffer_max_size = 1 << 25
	c.line.output_buffer_max_size = 1 << 22
	c.line.stream_peer = server.take_connection()
	_all.append(c)
	return c


## Its game is over from one moment to the next, as when the console's power goes.
func kill(c: Console) -> void:
	OS.kill(c.pid)
	_all.erase(c)


func _send_home() -> void:
	for c in _all:
		c.line.stream_peer.disconnect_from_host()
	OS.delay_msec(400 if _all else 0)
	for c in _all:
		if OS.is_process_running(c.pid):
			OS.kill(c.pid)
		_look_for_errors(c)
	_all.clear()


func _look_for_errors(c: Console) -> void:
	var bad: Array = Array(FileAccess.get_file_as_string(c.log).split("\n")).filter(func(l: String) -> bool: return l.begins_with("SCRIPT ERROR") or l.begins_with("ERROR"))
	ok(bad.is_empty(), "%s's log has no errors" % c.name, "%d: %s" % [bad.size(), bad.slice(0, 2)])


## By the code of a world, in a game that has codes.
func ways(host: Console) -> Array:
	var code: String = host.see().get("code", "")
	return [["join_code", code]] if code else []


## Knocks and is let in; older versions let everybody in. Seconds until the friend stands in the world, or -1.
func come_in(host: Console, guest: Console, way: Array) -> float:
	var t := Time.get_ticks_msec()
	var wrong: Variant = guest.ask(way)
	if wrong != "":
		ok(false, "%s can knock" % guest.name, wrong)
		return -1.0
	var end := Time.get_ticks_msec() + 20000
	while Time.get_ticks_msec() < end:
		if host.see().get("asking", []) == [guest.name]:
			host.ask(["allow", true])
		var s := guest.see()
		if s.arrived:
			return (Time.get_ticks_msec() - t) / 1000.0
		if s.state == Net.ALONE:
			return -1.0
		OS.delay_msec(20)
	return -1.0


## All that two players do together, once, in a few seconds.
func play_together(h: Console, g: Console, how := "") -> void:
	var at := Vector3(-1.0, 0.1, 14.0)
	h.ask(["stand", at, Vector3.FORWARD])
	g.ask(["stand", at + Vector3(2, 0, 0), Vector3.FORWARD])
	until(h, how + "the host sees the friend where they stand", func(d: Dictionary) -> bool: return who(d, g.name).shown and who(d, g.name).pos.distance_to(at + Vector3(2, 0, 0)) < 0.7)
	until(g, how + "and the friend sees the host", func(d: Dictionary) -> bool: return who(d, h.name).shown and who(d, h.name).pos.distance_to(at) < 0.7)
	h.ask(["write", "from the host " + how])
	g.ask(["write", "from the guest " + how])
	for c: Console in [h, g]:
		until(c, how + "%s reads both lines" % c.name, func(d: Dictionary) -> bool: return [h, g].all(func(x: Console) -> bool: return d.lines.any(func(l: Dictionary) -> bool: return l.who == x.name)))
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	var i := 1.0
	for c: Console in [h, g]:
		c.ask(["swap"])
		c.ask(["stand", hill + FOOT + Vector3(0, 0, i), Vector3.LEFT])
		i = -i
	OS.delay_msec(500)
	var was: int = h.see().rock
	h.ask(["dig", 3, 1.0])
	g.ask(["dig", 3, -1.0])
	until(h, how + "both dig, and it is one hill", func(d: Dictionary) -> bool: return d.rock != was and d.rock == g.see().rock)
	for c: Console in [h, g]:
		c.ask(["swap"])
	var n := _goblin(h)
	if n < 0:
		return
	var den: Vector3 = h.see().foes[n].pos
	g.ask(["stand", den + Vector3(0, 0.1, 1.3), Vector3.FORWARD])
	OS.delay_msec(500)
	var had: float = h.see().foes[n].hp
	g.ask(["strike"])
	until(h, how + "a blow of the friend's lands", func(d: Dictionary) -> bool: return not d.foes.has(n) or d.foes[n].hp < had)
	g.ask(["stand", at + Vector3(2, 0, 0), Vector3.FORWARD])
	for c: Console in [h, g]:
		c.ask(["heal"])


## A goblin that is still whole.
func _goblin(h: Console) -> int:
	var s := h.see()
	for n: int in s.foes:
		if s.foes[n].kind != "cookie" and s.foes[n].hp == s.foes[n].max:
			return n
	return -1


## What a player has read since the last time we asked.
var _read: Dictionary = {}
func words(c: Console) -> Array:
	var all: Array = c.see().get("said", [])
	var new := all.slice(int(_read.get(c, 0)))
	_read[c] = all.size()
	return new


## Seconds until both stand in one world again and each sees where the other has gone since, or -1. What a console still shows
## from before is no proof, so both take a few steps first.
var _steps := 0
func together_again(h: Console, g: Console, patience: float) -> float:
	_steps += 1
	var t := Time.get_ticks_msec()
	h.ask(["stand", Vector3(-3.0 + 5.0 * (_steps % 2), 0.1, 14.0), Vector3.FORWARD])
	g.ask(["stand", Vector3(-3.0 + 5.0 * (_steps % 2), 0.1, 18.0), Vector3.FORWARD])
	while Time.get_ticks_msec() - t < patience * 1000.0:
		var a := h.see()
		var b := g.see()
		if a.get("asking", []) == [g.name]:
			tell("        the host is asked about %s again" % g.name)
			h.ask(["allow", true])
		if a.friends.size() == 1 and b.friends.size() == 1 and b.arrived and a.rock == b.rock \
				and a.friends.values()[0].last.distance_to(b.pos) < 1.0 and b.friends.values()[0].last.distance_to(a.pos) < 1.0:
			return (Time.get_ticks_msec() - t) / 1000.0
		OS.delay_msec(50)
	return -1.0


# ------------------------------------------------------------------ one home

func _home() -> void:
	homes(["a:consoles=2"])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "a2")
	same(ash.ask(["open"]), "", "the world opens")
	var t := Time.get_ticks_msec()
	bea.ask(["look"])
	var s := until(bea, "the friend's console finds it by itself", func(d: Dictionary) -> bool: return d.worlds.size() == 1)
	tell("        found after %.1f s" % ((Time.get_ticks_msec() - t) / 1000.0))
	if s.worlds.size() == 1:
		same(s.worlds[0].address, HOST_AT, "at the host's own address")
	var took := come_in(ash, bea, ["join_code", s.worlds[0].code] if s.worlds and s.worlds[0].has("code") else ["join", HOST_AT])
	ok(took >= 0.0, "and comes in", words(bea))
	tell("        in the world after %.1f s" % took)
	play_together(ash, bea)


## Many access points do not pass on what is said to everybody at once. They answer for the others who has which address.
func _deaf() -> void:
	homes(["a:consoles=2"])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "a2")
	for p in ["port1", "port2"]:
		OS.execute("bridge", ["-n", _name + "_ra", "link", "set", "dev", p, "bcast_flood", "off"])
	for w: Array in [["a", "a2", GUEST_AT], ["a2", "a", HOST_AT]]:
		var said := []
		OS.execute("ip", ["netns", "exec", _name + "_" + w[1], "cat", "/sys/class/net/eth0/address"], said)
		_ip(["-n", _name + "_" + w[0], "neigh", "replace", w[2], "lladdr", said[0].strip_edges(), "dev", "eth0"])
	ash.ask(["open"])
	var t := Time.get_ticks_msec()
	bea.ask(["look"])
	until(bea, "a world is found where no search for everybody gets through", func(d: Dictionary) -> bool: return d.worlds.size() == 1, 20.0)
	tell("        found after %.1f s" % ((Time.get_ticks_msec() - t) / 1000.0))
	var took := come_in(ash, bea, ["join_code", ash.see().code] if ash.see().has("code") else ["join", HOST_AT])
	ok(took >= 0.0, "and joined", words(bea))


## A guest network, or "AP isolation": each console reaches the router and the internet, and neither the other.
func _apart() -> void:
	homes(["a:consoles=2"])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "a2")
	for p in ["port1", "port2"]:
		OS.execute("bridge", ["-n", _name + "_ra", "link", "set", "dev", p, "isolated", "on"])
	ash.ask(["open"])
	bea.ask(["look"])
	OS.delay_msec(4000)
	same(bea.see().worlds.size(), 0, "consoles kept apart do not find each other")
	for way: Array in ways(ash) + [["join", HOST_AT]]:
		var t := Time.get_ticks_msec()
		same(bea.ask(way), "", "%s: the friend may try" % way[0])
		until(bea, "%s: and is told that it failed" % way[0], func(d: Dictionary) -> bool: return d.state == Net.ALONE, 70.0)
		var read := words(bea)
		tell("        after %.1f s the friend reads: %s" % [(Time.get_ticks_msec() - t) / 1000.0, read])
		ok(read.any(func(l: String) -> bool: return l.contains("network")), "%s: the words name the network as a cause" % way[0], read)
	tell("        the host reads: %s" % [words(ash)])


# ------------------------------------------------------------------ the line goes, and comes back

func _pair() -> Array[Console]:
	homes(["a:consoles=2"])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "a2")
	ash.ask(["open"])
	ok(come_in(ash, bea, ["join", HOST_AT]) >= 0.0, "they play together")
	for c in [ash, bea]:
		words(c)
	return [ash, bea]


## Nothing gets through for a while. What a good connection does about it: nothing at all as long as the wait is short, and
## after a longer one they are together again within a few seconds of the line's return.
func _silence() -> void:
	var two := _pair()
	for secs: float in [1.0, 2.0, 3.0, 4.0, 6.0, 9.0, 15.0, 30.0, 55.0]:
		OS.delay_msec(4000) # the last one is forgotten
		hush(two[1], true)
		OS.delay_msec(int(secs * 1000.0))
		hush(two[1], false)
		var took := together_again(two[0], two[1], 40.0)
		var read := words(two[1])
		ok(took >= 0.0 and took < 5.0, "%.1f s without a line: together again within 5 s" % secs, "%.1f s" % took)
		if secs < 6.0:
			OS.delay_msec(6000) # it may still break when the line has long been back
			read += words(two[1])
			ok(read.is_empty(), "%.1f s without a line: too short to be told about" % secs, read)
		tell("        %.1f s after it came back; the friend read %s, the host %s" % [took, read, words(two[0])])
		if took < 0.0:
			return
	same(two[0].see().roster, ["Ash", "Bea"], "still under their own names")
	play_together(two[0], two[1], "after all that: ")
	hush(two[1], true)
	until(two[1], "after more than a minute the friend is home again", func(d: Dictionary) -> bool: return d.state == Net.ALONE and not d.visiting, 90.0)
	tell("        the friend read %s, the host %s" % [words(two[1]), words(two[0])])
	hush(two[1], false)
	ok(come_in(two[0], two[1], ["join", HOST_AT]) >= 0.0, "and can come back by knocking")


## The same silences with other numbers in the game, to see which would help. Not one of the cases that run by themselves.
## Why they matter (enet/protocol.c, enet_protocol_check_timeouts): what gets no answer is sent again after a wait that doubles
## every time. At the sixth try, 2^5 = 32, the connection ends as soon as 4 s are over, whether the line is back or not.
func _patience() -> void:
	const NEVER := 4000 # as many as Godot takes, it wants limit <= shortest <= longest: then only the longest wait ends it
	for l: Array in [
			["0: as it is (32, 4000, 9000)", [], 0.0, 0.0, 0.0],
			["A: (4000, 4000, 9000), so that tries which take longer and longer are no reason to give up", [NEVER, 4000, 9000], 0.0, 0.0, 0.0],
			["B: as it is, and a guest who has heard nothing for 4 s knocks again at once", [], 4.0, 0.0, 0.0],
			["C: A and B, and a knock is given up after 2 s and tried again after 1 s, instead of 5 s and 3 s", [NEVER, 4000, 9000], 4.0, 1.0, 2.0]]:
		_part = l[0].left(1) + "_"
		var two := _pair()
		for c in two:
			c.ask(["be_patient", l[1], l[2], l[3], l[4]])
		var row := PackedStringArray()
		for secs: float in [2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 12.0, 20.0]:
			OS.delay_msec(5000)
			hush(two[1], true)
			OS.delay_msec(int(secs * 1000.0))
			hush(two[1], false)
			var took := together_again(two[0], two[1], 40.0)
			var read := words(two[1])
			OS.delay_msec(6000)
			var later := words(two[1])
			row.append("%d: %.1f%s%s" % [secs, took, " told" if read else "", " BROKE LATER" if later else ""])
		tell("        %s\n          seconds without a line: seconds until together again: %s" % [l[0], ", ".join(row)])
		_send_home()


func _cable() -> void:
	var two := _pair()
	for c: Array in [[1, GUEST_AT, 5.0], [1, GUEST_AT, 20.0], [0, HOST_AT, 5.0], [0, HOST_AT, 20.0], [0, HOST_AT, 45.0]]:
		OS.delay_msec(4000)
		var x := two[c[0]]
		pull(x)
		OS.delay_msec(int(c[2] * 1000.0))
		if c[0] == 0:
			var early := words(x)
			ok(not early.has("Your world is open again."), "%s's cable out for %d s: nobody is told that the world is open while it is out" % [x.name, c[2]], early)
		plug(x, c[1])
		var took := together_again(two[0], two[1], 40.0)
		ok(took >= 0.0, "%s's cable out for %d s: together again" % [x.name, c[2]], [two[0].see().state, two[1].see().state])
		tell("        %.1f s after it was back in; the friend read %s, the host %s" % [took, words(two[1]), words(two[0])])
		if took < 0.0:
			return
	play_together(two[0], two[1], "after all that: ")


## The router has restarted, and hands out another address.
func _moved() -> void:
	var two := _pair()
	pull(two[1])
	OS.delay_msec(8000)
	plug(two[1], "192.168.1.31")
	var took := together_again(two[0], two[1], 60.0)
	ok(took >= 0.0, "the friend's console has a new address: together again", [two[0].see().state, two[1].see().state])
	tell("        after %.1f s; the friend read %s, the host %s" % [took, words(two[1]), words(two[0])])
	pull(two[0])
	OS.delay_msec(8000)
	plug(two[0], "192.168.1.30")
	took = together_again(two[0], two[1], 80.0)
	ok(took >= 0.0, "the host's console has a new address: together again", [two[0].see().state, two[1].see().state])
	tell("        after %.1f s; the friend read %s, the host %s" % [took, words(two[1]), words(two[0])])
	if took < 0.0:
		var way: Array = (ways(two[0]) + [["join", "192.168.1.30"]])[0]
		ok(come_in(two[0], two[1], way) >= 0.0, "by hand, with %s, the friend finds it again" % [way], words(two[1]))


## A console's game ends without a word.
func _crash() -> void:
	var two := _pair()
	var ash := two[0]
	var bea := two[1]
	bea.ask(["leave"])
	until(bea, "the friend is at home", func(d: Dictionary) -> bool: return d.state == Net.ALONE)
	bea.ask(["swap"])
	bea.ask(["dig", 4, 3.0])
	bea.ask(["swap"])
	bea.ask(["stand", Vector3(-4, 0.1, 18), Vector3.FORWARD])
	OS.delay_msec(300)
	var home: Dictionary = bea.see()
	ok(come_in(ash, bea, ["join", HOST_AT]) >= 0.0, "the friend is back in the host's world")
	play_together(ash, bea)
	bea.ask(["saved"])
	kill(bea)
	until(ash, "the friend's game has crashed, and the host sees them go", func(d: Dictionary) -> bool: return d.friends.is_empty(), 30.0)
	bea = bring("Bea", "a2", true)
	var s := bea.see()
	ok(s.rock == home.rock, "the friend's own hill is as they left it")
	ok(s.pos.distance_to(home.pos) < 1.5, "and they stand where they stood", [s.pos, home.pos])
	var took := come_in(ash, bea, ["join", HOST_AT])
	ok(took >= 0.0, "and come back into the world", words(bea))
	same(ash.see().roster, ["Ash", "Bea"], "under their own name")
	words(bea)
	# and now the host
	kill(ash)
	until(bea, "the host's game has crashed, and the friend is told", func(d: Dictionary) -> bool: return not d.said.is_empty(), 30.0)
	var t := Time.get_ticks_msec()
	ash = bring("Ash", "a", true)
	ash.ask(["open"])
	took = together_again(ash, bea, 60.0)
	ok(took >= 0.0, "the host opens the same world again: the friend is back in it", [ash.see().state, bea.see().state])
	tell("        %.1f s after the host's game was started again; the friend read %s" % [(Time.get_ticks_msec() - t) / 1000.0, words(bea)])


# ------------------------------------------------------------------ two homes

## Nobody has done anything to a router.
func _far() -> void:
	homes([])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "b")
	ash.ask(["open"])
	for way: Array in ways(ash) + [["join", HOST_AT], ["join", OUTSIDE]]:
		var t := Time.get_ticks_msec()
		bea.ask(way)
		until(bea, "%s: the friend is told that it failed" % [way], func(d: Dictionary) -> bool: return d.state == Net.ALONE, 90.0)
		tell("        after %.1f s the friend reads: %s" % [(Time.get_ticks_msec() - t) / 1000.0, words(bea)])


## The host's router passes UDP 28765 on to the console: one line, typed once into the router's own page.
func _forward() -> void:
	homes(["a:forward=%d" % Net.PORT, "delay=20", "jitter=6", "loss=0.5"])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "b")
	ash.ask(["open"])
	var took := come_in(ash, bea, ["join", OUTSIDE])
	ok(took >= 0.0, "a friend in another home comes in at the host's outside address", words(bea))
	tell("        in the world after %.1f s" % took)
	if took < 0.0:
		return
	play_together(ash, bea)
	words(bea)
	# the friend's game is put aside, as when they look at another app
	bea.ask(["aside", true])
	OS.delay_msec(8000)
	bea.ask(["aside", false])
	took = together_again(ash, bea, 40.0)
	ok(took >= 0.0, "put aside for 8 s and back", bea.see().state)
	tell("        %.1f s after they came back; the friend read %s" % [took, words(bea)])
	play_together(ash, bea, "and again: ")


## A port that is open to a friend is open to everybody: noise, and the first word of a connection nobody goes on with. First as
## much of it as an address on the internet may meet, and more; then a flood, which is an attack and may cut the friend off.
const NOISE := """
import os, random, socket, struct, sys, time
random.seed(3)
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
s.setblocking(False)
end, n = time.monotonic() + float(sys.argv[3]), 0
at_once, words = int(sys.argv[4]), float(sys.argv[5])
while time.monotonic() < end:
    for _ in range(at_once):
        if random.random() >= words:
            packet = os.urandom(random.choice([0, 1, 4, 9, 40, 200, 1392]))
        else:
            packet = struct.pack('!HHBBH', 0x8FFF, n & 0xFFFF, 0x82, 0xFF, 1) + struct.pack('!HBBIIIIIIIIII', random.randrange(4), 0xFF, 0xFF, 1392, 65536, 3, 0, 0, 5000, 2, 2, random.getrandbits(32), 0)
        try:
            s.sendto(packet, (sys.argv[1], int(sys.argv[2])))
            n += 1
        except OSError:
            pass
    time.sleep(0.004 if at_once > 1 else 0.025)
print(n)
"""

func _strangers() -> void:
	homes(["a:forward=%d" % Net.PORT, "delay=10"])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "b")
	ash.ask(["open"])
	ok(come_in(ash, bea, ["join", OUTSIDE]) >= 0.0, "they play together")
	words(bea)
	var sent := _run("run", PackedStringArray(["b", "python3", "-c", NOISE, OUTSIDE, str(Net.PORT), "20", "1", "0.005"]))
	var read := words(bea)
	ok(read.is_empty(), "%s packets of strangers in 20 s, and the friend has not noticed" % sent.strip_edges(), read)
	sent = _run("run", PackedStringArray(["b", "python3", "-c", NOISE, OUTSIDE, str(Net.PORT), "10", "20", "0.3"]))
	var took := together_again(ash, bea, 60.0)
	ok(took >= 0.0, "a flood of %s packets in 10 s: together again afterwards" % sent.strip_edges(), took)
	tell("        %.1f s after it ended; the friend read %s" % [took, words(bea)])
	play_together(ash, bea, "after the strangers: ")
	bea.ask(["leave"])
	OS.delay_msec(12000)
	ok(come_in(ash, bea, ["join", OUTSIDE]) >= 0.0, "and the friend can go and come again", words(bea))


# ------------------------------------------------------------------ how good it looks on a bad line

func _line() -> void:
	tell("        one way: delay ms, jitter ms, loss %. 'behind': how old what you see of a friend is. 'still': longest they stand frozen")
	tell("        while they walk. 'step': furthest they move in one frame (walking makes 0.08 m). 'blows': landed of those struck.")
	for l: Array in [[2, 2, 0.0], [15, 8, 0.5], [30, 20, 1.0], [60, 40, 2.0], [100, 60, 4.0]]:
		_one_line(l[0], l[1], l[2])


func _one_line(delay: int, jitter: int, loss: float) -> void:
	homes(["a:forward=%d" % Net.PORT, "delay=%d" % delay, "jitter=%d" % jitter, "loss=%s" % loss])
	_part = "%d+%d_" % [delay, jitter]
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "b")
	var name_ := "%d+%d ms, %s %%" % [delay, jitter, loss]
	ash.ask(["open"])
	var took := come_in(ash, bea, ["join", OUTSIDE])
	ok(took >= 0.0, name_ + ": they come together", words(bea))
	if took < 0.0:
		return
	var row := "        %s: in after %.1f s" % [name_, took]
	# each walks in a circle and is watched by the other
	ash.ask(["stand", Vector3(-1, 0.1, 14), Vector3.FORWARD])
	bea.ask(["stand", Vector3(-1, 0.1, 20), Vector3.FORWARD])
	OS.delay_msec(1500)
	var sent := traffic(ash)
	for c: Console in [ash, bea]:
		c.ask(["trace", true])
		c.ask(["go_round", true])
	OS.delay_msec(12000)
	var a: Dictionary = ash.ask(["trace", false]).rows
	var b: Dictionary = bea.ask(["trace", false]).rows
	sent = (traffic(ash) - sent) * 8.0 / 12.0 / 1000.0
	for c: Console in [ash, bea]:
		c.ask(["go_round", false])
	for x: Array in [["the friend on the host's", b.me, a.get("friend Bea", PackedFloat64Array())], ["the host on the friend's", a.me, b.get("friend Ash", PackedFloat64Array())]]:
		var m := compare(x[1], x[2])
		row += "; %s: %d ms behind, still %d ms, step %.2f m, off %.2f m" % [x[0], m.behind, m.still, m.step, m.off]
		ok(m.still < 400.0 and m.step < 1.0, "%s: %s television walks and does not freeze or jump" % [name_, x[0]], m)
	row += "; host sends %d kbit/s, hears %d" % [sent.x, sent.y]
	# blows of the friend's at a goblin that takes them all
	var n := _goblin(ash)
	ash.ask(["dummy", n])
	var den: Vector3 = ash.see().foes[n].pos
	bea.ask(["heal"])
	bea.ask(["stand", den + Vector3(0, 0.1, 1.3), Vector3.FORWARD])
	OS.delay_msec(1500)
	var at: Vector3 = bea.see().foes[n].pos
	bea.ask(["stand", at + Vector3(0, 0.05, 1.2), Vector3.FORWARD])
	OS.delay_msec(500)
	for c: Console in [ash, bea]:
		c.ask(["trace", true])
	bea.ask(["swing", 30])
	while int(bea.ask(["swings_left"])) > 0:
		bea.ask(["heal"]) # there are other goblins about
		OS.delay_msec(100)
	OS.delay_msec(1500)
	a = ash.ask(["trace", false]).rows
	b = bea.ask(["trace", false]).rows
	var landed := falls(a["foe %d" % n]).size()
	row += "; blows %d of 30" % landed
	ok(landed >= 29, "%s: blows that hit are counted" % name_, "%d of 30" % landed)
	# both dig at once
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	for x: Array in [[ash, 1.0], [bea, -1.0]]:
		x[0].ask(["swap"])
		x[0].ask(["stand", hill + FOOT + Vector3(0, 0, x[1]), Vector3.LEFT])
	until(ash, name_ + ": both stand at the hill", func(d: Dictionary) -> bool: return who(d, "Bea").last.distance_to(hill + FOOT + Vector3(0, 0, -1.0)) < 1.0)
	for i in 12:
		ash.ask(["dig", 1, 0.2])
		bea.ask(["dig", 1, 0.0])
		OS.delay_msec(420)
	var t := Time.get_ticks_msec()
	until(ash, name_ + ": both dug in one place, and it is one hill", func(d: Dictionary) -> bool: return d.rock == bea.see().rock)
	row += "; one hill after %.1f s" % ((Time.get_ticks_msec() - t) / 1000.0)
	var j: Array = Array(ash.ask(["journal"])) + Array(bea.ask(["journal"]))
	var refused := j.filter(func(x: String) -> bool: return x.contains("was refused")).size()
	row += "; refused swings %d, rock sent again %d" % [refused, j.filter(func(x: String) -> bool: return x.contains("is not the host's")).size()]
	same(refused, 0, name_ + ": no swing of the friend's pick is refused")
	for c: Console in [ash, bea]:
		same(c.ask(["fallen"]), [], "%s: %s has not fallen through the land" % [name_, c.name])
	for c: Console in [ash, bea]:
		c.ask(["swap"])
	row += "; " + _tells(ash, bea)
	tell(row)


## A goblin goes for the friend: how long its warning is to be seen on their television before the blow, and on the host's.
func _tells(ash: Console, bea: Console) -> String:
	var n := -1
	var s := ash.see()
	for k: int in s.foes:
		if s.foes[k].kind != "cookie" and s.foes[k].max < 100000.0:
			n = k
	if n < 0:
		return "no goblin left"
	bea.ask(["heal"])
	bea.ask(["stand", s.foes[n].pos + Vector3(0, 0.1, 1.4), Vector3.FORWARD])
	for c: Console in [ash, bea]:
		c.ask(["trace", true])
	for i in 40:
		OS.delay_msec(300)
		bea.ask(["heal"])
	ash.ask(["trace", false])
	var r: Dictionary = bea.ask(["trace", false])
	var rows: PackedFloat64Array = r.rows.get("foe %d" % n, PackedFloat64Array())
	bea.ask(["stand", Vector3(-1, 0.1, 20), Vector3.FORWARD])
	var seen: Array[int] = []
	for b: Array in r.blows:
		if b[1] != n:
			continue
		var began := -1.0
		for i in range(0, rows.size(), 6):
			if rows[i] > b[0]:
				break
			var telling := int(rows[i + 4]) == SliceFoe.TELL
			if telling and (i == 0 or int(rows[i - 2]) != SliceFoe.TELL):
				began = rows[i]
		if began > 0.0 and b[0] - began < 3.0:
			seen.append(int((b[0] - began) * 1000.0))
	return "a goblin's warning is seen %s ms before its blow (the host's own: %d)" % [seen, int(float(GameData.foes.goblin.attack.tell) * 1000.0)]


## Every fall of a foe's health in a record.
func falls(rows: PackedFloat64Array) -> Array[float]:
	var out: Array[float] = []
	for i in range(6, rows.size(), 6):
		if rows[i + 5] < rows[i - 1]:
			out.append(rows[i])
	return out


## Lays what one console drew over where the hero truly was.
func compare(truth: PackedFloat64Array, drawn: PackedFloat64Array) -> Dictionary:
	var m := {"behind": -1, "still": 0.0, "step": 0.0, "off": -1.0}
	if truth.size() < 60 or drawn.size() < 60:
		return m
	var best := INF
	for late in range(0, 1500, 10):
		var sum := 0.0
		var count := 0
		var k := 0
		for i in range(0, drawn.size(), 12):
			var t := drawn[i] - late / 1000.0
			while k + 12 < truth.size() and truth[k + 6] < t:
				k += 6
			if truth[k] > t:
				continue
			sum += _at(truth, k, t).distance_to(Vector3(drawn[i + 1], drawn[i + 2], drawn[i + 3]))
			count += 1
		if count > 20 and sum / count < best:
			best = sum / count
			m.behind = late
			m.off = best
	# not the first second: they stood still a moment ago, and what is seen is a little behind
	var since := 6
	while since < drawn.size() and drawn[since] < drawn[0] + 1.0:
		since += 6
	for i in range(since + 6, drawn.size(), 6):
		var here := Vector3(drawn[i + 1], drawn[i + 2], drawn[i + 3])
		m.step = maxf(m.step, here.distance_to(Vector3(drawn[i - 5], drawn[i - 4], drawn[i - 3])))
		if here.distance_to(Vector3(drawn[since + 1], drawn[since + 2], drawn[since + 3])) > 0.06:
			since = i
		else:
			m.still = maxf(m.still, (drawn[i] - drawn[since]) * 1000.0)
	return m


static func _at(rows: PackedFloat64Array, k: int, t: float) -> Vector3:
	var a := Vector3(rows[k + 1], rows[k + 2], rows[k + 3])
	if k + 6 >= rows.size() or rows[k + 6] <= rows[k]:
		return a
	return a.lerp(Vector3(rows[k + 7], rows[k + 8], rows[k + 9]), clampf((t - rows[k]) / (rows[k + 6] - rows[k]), 0.0, 1.0))


# ------------------------------------------------------------------ one tunnel, two picks

## Both dig into the hill in the same place as players do, with the trigger and the stick, for a minute. Then the host digs the
## ground from under the friend's feet.
func _tunnel() -> void:
	for l: Array in [["a home network", ["a:forward=%d" % Net.PORT, "delay=1"]], ["two homes, 30+20 ms, 1 %", ["a:forward=%d" % Net.PORT, "delay=30", "jitter=20", "loss=1"]]]:
		homes(l[1])
		_part = "%d_" % l[1].size()
		var ash := bring("Ash", "a")
		var bea := bring("Bea", "b")
		ash.ask(["open"])
		if come_in(ash, bea, ["join", OUTSIDE]) < 0.0:
			ok(false, "%s: they play together" % l[0], words(bea))
			return
		var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
		var z := 0.8
		for c: Console in [ash, bea]:
			c.ask(["take_the_pick"])
			c.ask(["stand", hill + FOOT + Vector3(0, 0, z), Vector3.LEFT])
			c.ask(["fallen"])
			z = -z
		OS.delay_msec(1000)
		var from := {ash: ash.see(), bea: bea.see()}
		for c: Console in [ash, bea]:
			c.ask(["dig_on", true])
		var far := 0.0
		for i in 120:
			OS.delay_msec(500)
			var a := ash.see()
			var b := bea.see()
			for c: Console in [ash, bea]:
				c.ask(["heal"])
			if who(a, "Bea").shown:
				far = maxf(far, who(a, "Bea").pos.distance_to(b.pos))
		for c: Console in [ash, bea]:
			c.ask(["dig_on", false])
		OS.delay_msec(1500)
		var row := "        %s" % l[0]
		for c: Console in [ash, bea]:
			var s := c.see()
			var fell: Array = c.ask(["fallen"])
			ok(fell.is_empty(), "%s: %s digs for a minute and does not fall through the land" % [l[0], c.name], fell)
			row += "; %s is %.1f m in, %.1f m up" % [c.name, from[c].pos.x - s.pos.x, s.pos.y]
		until(ash, "%s: it is one tunnel" % l[0], func(d: Dictionary) -> bool: return d.rock == bea.see().rock)
		var dug := int(ash.ask(["places_dug"]))
		ok(dug > 400 and from.keys().all(func(c: Console) -> bool: return from[c].pos.x - c.see().pos.x > 2.0), "%s: they have dug, and walked into what they dug" % l[0], dug)
		row += "; %d places dug; a friend was seen at most %.1f m from where they were" % [dug, far]
		var j: Array = Array(ash.ask(["journal"])) + Array(bea.ask(["journal"]))
		var refused := j.filter(func(x: String) -> bool: return x.contains("was refused"))
		ok(refused.is_empty(), "%s: no swing of the friend's pick is refused" % l[0], refused.slice(0, 5))
		row += "; refused swings %d, rock sent again %d" % [refused.size(), j.filter(func(x: String) -> bool: return x.contains("is not the host's")).size()]
		# the ground from under the friend's feet
		bea.ask(["stand", hill + FOOT + Vector3(-1.2, 0.8, 3.0), Vector3.LEFT])
		OS.delay_msec(1200)
		var up: float = bea.see().pos.y
		for i in 8:
			ash.ask(["stand", bea.see().pos + Vector3(1.5, 0.3, 0), Vector3.LEFT])
			ash.ask(["dig_at", bea.see().pos])
			OS.delay_msec(450)
		OS.delay_msec(1500)
		var s := bea.see()
		var fell: Array = bea.ask(["fallen"])
		ok(fell.is_empty() and s.pos.y < up - 0.3, "%s: the friend sinks into the hole that is dug under them, and no further" % l[0], [up, s.pos, fell])
		ok(who(ash.see(), "Bea").pos.distance_to(s.pos) < 0.5, "%s: and the host sees them in it" % l[0], [who(ash.see(), "Bea").pos, s.pos])
		row += "; dug under, the friend sank %.1f m" % (up - s.pos.y)
		tell(row)


# ------------------------------------------------------------------ a home of one's own, with a friend in the world

## Nobody builds together, as in the web game: homes are out of sight meanwhile. So each must find their own again as it was.
func _homestead() -> void:
	homes(["a:forward=%d" % Net.PORT, "delay=1"])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "b")
	var had := {}
	for c: Console in [ash, bea]:
		had[c] = c.ask(["build_home"])
		ok(had[c].pieces.size() == 4 and had[c].shown == 4, "%s has a floor, a bed, a chest and a bench" % c.name, had[c])
	ash.ask(["open"])
	if come_in(ash, bea, ["join", OUTSIDE]) < 0.0:
		ok(false, "they play together", words(bea))
		return
	for c: Console in [ash, bea]:
		until(c, "%s's home is out of sight while they play together" % c.name, func(_d: Dictionary) -> bool: return c.ask(["homestead"]).shown == 0)
		var refused: Array = c.ask(["try_to_build"])
		ok(not refused[0] and refused[1], "%s cannot build meanwhile, and is told why" % c.name, refused)
	ok(ash.ask(["saved_home"]) == had[ash].kept and bea.ask(["saved_home"]) == had[bea].kept, "both homes are in the saves meanwhile")
	# the friend digs where the host's house stands: neither of them can see it
	for c: Console in [ash, bea]:
		c.ask(["take_the_pick"])
	var under: Vector3 = had[ash].floor
	bea.ask(["stand", under + Vector3(1.8, 0.5, 0), Vector3.LEFT])
	ash.ask(["stand", under + Vector3(20, 0.5, 0), Vector3.LEFT])
	OS.delay_msec(1200)
	var why := {}
	for i in 6:
		why[bea.ask(["dig_down", under])] = true
		OS.delay_msec(450)
	var read: String = bea.see().speech
	ok(read.contains("home"), "and the friend reads why the ground does not give", [read])
	until(bea, "and sees it whole again", func(_d: Dictionary) -> bool: return bea.ask(["ground_at", under]) > under.y - 0.4, 12.0)
	ok(ash.ask(["ground_at", under]) > under.y - 0.4, "a friend cannot dig the ground from under the host's house", "it lies %.1f m lower; the friend was told %s" % [under.y - ash.ask(["ground_at", under]), why.keys()])
	bea.ask(["leave"])
	for c: Console in [ash, bea]:
		until(c, "%s's home is back when they part" % c.name, func(_d: Dictionary) -> bool: return c.ask(["homestead"]).shown == 4)
		var now: Dictionary = c.ask(["homestead"])
		ok(now.kept == had[c].kept, "%s's home has every piece, and the chest what was in it" % c.name, [had[c].kept, now.kept])
		ok(now.floor.distance_to(had[c].floor) < 0.1, "%s's house stands where it stood" % c.name, [had[c].floor, now.floor])


# ------------------------------------------------------------------ the ore that stands in the open land

## Each works their own, as in the web game: one player's blows take nothing from the other.
func _seams() -> void:
	homes(["a:forward=%d" % Net.PORT, "delay=1"])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "b")
	ash.ask(["open"])
	if come_in(ash, bea, ["join", OUTSIDE]) < 0.0:
		ok(false, "they play together", words(bea))
		return
	var all: Array = ash.ask(["seams"])
	ok(all.size() == 13 and bea.ask(["seams"]) == all, "both see the same thirteen seams, whole", all.size())
	var first: Array = all.filter(func(s: Array) -> bool: return s[1] == "stone")[0]
	for c: Console in [ash, bea]:
		c.ask(["take_the_pick"])
		c.ask(["stand", first[2] + Vector3(2.2, 0.5, 0), Vector3.LEFT])
	OS.delay_msec(1500)
	var got: Dictionary = ash.ask(["work_seam", first[0]])
	ok(got.left == 0 and got.drops.values().reduce(func(a: int, b: int) -> int: return a + b, 0) > 0, "the host breaks one and is paid", got)
	OS.delay_msec(1000)
	ok(bea.ask(["seams"]) == all, "it still stands whole for the friend")
	var hers: Dictionary = bea.ask(["work_seam", first[0]])
	ok(hers.left == 0 and hers.drops == got.drops, "who breaks it too and is paid the same", [got, hers])
	OS.delay_msec(1500)
	ok(ash.see().friends.size() == 1 and bea.see().arrived, "and they still play together")


# ------------------------------------------------------------------ both bosses, side by side

## Both in the ring, both strike with their own weapon, and the friend strikes last.
func _bosses() -> void:
	for l: Array in [["a home network", ["a:forward=%d" % Net.PORT, "delay=1"]], ["two homes, 30+20 ms, 1 %", ["a:forward=%d" % Net.PORT, "delay=30", "jitter=20", "loss=1"]]]:
		homes(l[1])
		_part = "%d_" % l[1].size()
		var ash := bring("Ash", "a")
		var bea := bring("Bea", "b")
		ash.ask(["open"])
		if come_in(ash, bea, ["join", OUTSIDE]) < 0.0:
			ok(false, "%s: they play together" % l[0], words(bea))
			return
		for kind: String in ["cookie", "bram"]:
			_one_boss(ash, bea, kind, "%s, %s: " % [l[0], kind])
		var a := ash.see()
		var b := bea.see()
		ok(a.arrived or a.friends.size() == 1 and b.arrived, "%s: they still play together" % l[0])
		_send_home()


func _one_boss(ash: Console, bea: Console, kind: String, how: String) -> void:
	var is_it := func(d: Dictionary) -> bool: return d.foes.values().any(func(f: Dictionary) -> bool: return f.kind == kind)
	var h := until(ash, how + "he is there", is_it)
	until(bea, how + "for the friend too", is_it)
	var n: int = h.foes.keys().filter(func(k: int) -> bool: return h.foes[k].kind == kind)[0]
	var xp := {ash: h.xp, bea: bea.see().xp}
	var at: Vector3 = h.foes[n].pos
	var side := {ash: Vector3(-1.2, 0.2, 1.6), bea: Vector3(1.2, 0.2, 1.6)}
	for c: Console in [ash, bea]:
		c.ask(["stand", at + side[c] * 2.0, Vector3.FORWARD])
	until(ash, how + "he wakes", func(d: Dictionary) -> bool: return foe(d, n).state != SliceFoe.IDLE)
	var hurt := {ash: 0, bea: 0}
	var struck := {ash: 0, bea: 0}
	var apart := 0.0
	ash.ask(["hurt_foe", n, int(h.foes[n].max * 0.45)]) # the first half of it is not played
	var end := Time.get_ticks_msec() + 45000
	while Time.get_ticks_msec() < end and (struck[ash] < 3 or struck[bea] < 3):
		for c: Console in [ash, bea]:
			var s := ash.see()
			if not s.foes.has(n):
				break
			var mine := c.see()
			if mine.hp < 60.0:
				hurt[c] += 1
				c.ask(["heal"])
			if mine.foes.has(n):
				apart = maxf(apart, mine.foes[n].pos.distance_to(s.foes[n].pos))
			c.ask(["stand", (mine if mine.foes.has(n) else s).foes[n].pos + side[c], Vector3.FORWARD])
			OS.delay_msec(120)
			var had: float = ash.see().foes.get(n, {"hp": 0.0}).hp
			c.ask(["strike"])
			OS.delay_msec(420)
			if ash.see().foes.get(n, {"hp": 0.0}).hp < had:
				struck[c] += 1
	ok(struck[ash] >= 3 and struck[bea] >= 3, how + "blows of both land on him", [struck[ash], struck[bea]])
	for c: Console in [ash, bea]:
		c.ask(["heal"])
	# all but the last blow; that is the friend's own
	var left: float = ash.see().foes[n].hp
	if left > 2.0:
		ash.ask(["blunt", n, int(left) - 1])
	for i in 40:
		var s := bea.see()
		if not s.foes.has(n) or s.foes[n].hp <= 0.0:
			break
		bea.ask(["heal"])
		ash.ask(["heal"])
		bea.ask(["stand", s.foes[n].pos + side[bea], Vector3.FORWARD])
		OS.delay_msec(120)
		bea.ask(["strike"])
		OS.delay_msec(420)
	for c: Console in [ash, bea]:
		var s := until(c, how + "he has fallen for %s" % c.name, func(d: Dictionary) -> bool: return d.flags.has(kind) and not is_it.call(d))
		xp[c] = s.xp - xp[c]
	ok(xp[ash] == xp[bea] and xp[ash] > 0, how + "both are paid the same", [xp[ash], xp[bea]])
	for c: Console in [ash, bea]:
		c.ask(["heal"])
		c.ask(["stand", Vector3(-1.5 if c == ash else 1.5, 0.1, 20), Vector3.FORWARD])
	tell("        %s%d experience each; drawn at most %.1f m from where he is" % [how, xp[ash], apart])


# ------------------------------------------------------------------ both bosses from the first blow to the last

## Nothing is shortened: both strike with the knife they came with until he falls. Whoever is low is healed, for the lab has no
## thumbs to dodge with; how often is told. So it shows that a whole fight holds between two consoles, not how hard it is.
func _fights() -> void:
	homes(["a:forward=%d" % Net.PORT, "delay=30", "jitter=20", "loss=1"])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "b")
	ash.ask(["open"])
	if come_in(ash, bea, ["join", OUTSIDE]) < 0.0:
		ok(false, "they play together", words(bea))
		return
	for kind: String in ["cookie", "bram"]:
		_whole_fight(ash, bea, kind)


func _whole_fight(ash: Console, bea: Console, kind: String) -> void:
	var is_it := func(d: Dictionary) -> bool: return d.foes.values().any(func(f: Dictionary) -> bool: return f.kind == kind)
	var h := until(ash, kind + " is there", is_it)
	until(bea, kind + ": for the friend too", is_it)
	var n: int = h.foes.keys().filter(func(k: int) -> bool: return h.foes[k].kind == kind)[0]
	var xp := {ash: h.xp, bea: bea.see().xp}
	var side := {ash: Vector3(-1.0, 0.2, 1.3), bea: Vector3(1.0, 0.2, 1.3)}
	var whole: float = h.foes[n].max
	var healed := {ash: 0, bea: 0}
	var phases := {ash: {}, bea: {}}
	var health := 0.0 ## the most the two consoles ever differed about his
	var apart := 0.0
	var back := 0 ## times he was whole again: he began anew
	var least := whole
	var t := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t < 420000:
		var a := ash.see()
		if not a.foes.has(n):
			break
		if a.foes[n].hp > least + 1.0:
			back += 1
		least = a.foes[n].hp
		var b := bea.see()
		if b.foes.has(n):
			health = maxf(health, absf(b.foes[n].hp - a.foes[n].hp))
			apart = maxf(apart, b.foes[n].pos.distance_to(a.foes[n].pos))
		for c: Console in [ash, bea]:
			var s: Dictionary = a if c == ash else b
			if s.foes.has(n):
				phases[c][s.foes[n].get("phase", 0)] = true
				c.ask(["stand", s.foes[n].pos + side[c], Vector3.FORWARD])
			if s.hp < 60.0:
				healed[c] += 1
				c.ask(["heal"])
		OS.delay_msec(60)
		for c: Console in [ash, bea]:
			c.ask(["strike"])
		OS.delay_msec(300)
	var took := (Time.get_ticks_msec() - t) / 1000.0
	for c: Console in [ash, bea]:
		var s := until(c, "%s falls for %s after a whole fight" % [kind, c.name], func(d: Dictionary) -> bool: return d.flags.has(kind) and not is_it.call(d))
		xp[c] = s.xp - xp[c]
	ok(xp[ash] >= (400 if kind == "cookie" else 700) and bea.see().friends.size() == 1, kind + ": both are paid, and still together", [xp[ash], xp[bea]])
	ok(back == 0, kind + ": he never begins anew under their blows", back)
	tell("        %s: %d health in %.0f s; healed %d and %d times; phases seen %s and %s; experience %d and %d; the consoles differed by at most %d health and %.1f m" % [kind, int(whole), took, healed[ash], healed[bea], phases[ash].keys(), phases[bea].keys(), xp[ash], xp[bea], int(health), apart])
	for c: Console in [ash, bea]:
		c.ask(["heal"])
		c.ask(["stand", Vector3(-1.5 if c == ash else 1.5, 0.1, 20), Vector3.FORWARD])


# ------------------------------------------------------------------ help for a friend, over a line between two homes

## Each pulls the other up, and once the friend's line breaks while they lie there.
func _rescue() -> void:
	for l: Array in [["a home network", ["a:forward=%d" % Net.PORT, "delay=1"]], ["two homes, 30+20 ms, 1 %", ["a:forward=%d" % Net.PORT, "delay=30", "jitter=20", "loss=1"]], ["a poor line, 100+60 ms, 4 %", ["a:forward=%d" % Net.PORT, "delay=100", "jitter=60", "loss=4"]]]:
		homes(l[1])
		_part = "%s_" % str(l[0]).left(6).replace(" ", "")
		var how: String = l[0] + ": "
		var ash := bring("Ash", "a")
		var bea := bring("Bea", "b")
		ash.ask(["open"])
		if come_in(ash, bea, ["join", OUTSIDE]) < 0.0:
			ok(false, how + "they play together", words(bea))
			return
		var here := Vector3(-1.0, 0.1, 14.0)
		for both: Array in [[ash, bea], [bea, ash]]:
			_pulled_up(both[0], both[1], here, how)
			ash.ask(["later", 100.0])
		# their line breaks while they lie there: once before anybody helps, once with Ash's hand on them
		for helping: bool in [false, true]:
			var case := how + ("the line breaks under a rescue: " if helping else "the line breaks before one: ")
			ash.ask(["later", 100.0])
			for c: Array in [[ash, Vector3.ZERO], [bea, Vector3(1.5, 0, 0)]]:
				c[0].ask(["heal"])
				c[0].ask(["stand", here + c[1], Vector3.FORWARD])
			until(ash, case + "both stand there", func(d: Dictionary) -> bool: return who(d, "Bea").pos.distance_to(here + Vector3(1.5, 0, 0)) < 0.5)
			bea.ask(["die"])
			until(ash, case + "Bea lies there", func(d: Dictionary) -> bool: return d.offer == "Revive Bea (hold)")
			if helping:
				ash.ask(["hold", true])
				until(bea, case + "Ash is at it", func(d: Dictionary) -> bool: return d.by == "Ash")
			var was: int = bea.see().id
			pull(bea)
			OS.delay_msec(3000)
			plug(bea, GUEST_AT)
			var t := Time.get_ticks_msec()
			until(bea, case + "she is back, and still down", func(d: Dictionary) -> bool: return d.state == Net.GUEST and d.id != was and d.arrived and d.down, 25.0)
			var back := (Time.get_ticks_msec() - t) / 1000.0
			ash.ask(["hold", false]) # a new press, as thumbs do when nothing goes on
			until(ash, case + "Ash can help", func(d: Dictionary) -> bool: return who(d, "Bea").get("id", 0) != was and d.offer == "Revive Bea (hold)")
			ash.ask(["hold", true])
			until(bea, case + "she stands again", func(d: Dictionary) -> bool: return d.hp > 0.0 and not d.down, 12.0)
			ash.ask(["hold", false])
			tell("        %sback %.1f s after the cable, up after %.1f s" % [case, back, (Time.get_ticks_msec() - t) / 1000.0])
		_send_home()


func _pulled_up(helper: Console, fallen: Console, here: Vector3, how: String) -> void:
	for c: Array in [[helper, Vector3.ZERO], [fallen, Vector3(1.5, 0, 0)]]:
		c[0].ask(["heal"])
		c[0].ask(["stand", here + c[1], Vector3.FORWARD])
	until(helper, how + "%s sees %s there" % [helper.name, fallen.name], func(d: Dictionary) -> bool: return who(d, fallen.name).pos.distance_to(here + Vector3(1.5, 0, 0)) < 0.5)
	fallen.ask(["die"])
	until(helper, how + "%s can help" % helper.name, func(d: Dictionary) -> bool: return d.offer == "Revive %s (hold)" % fallen.name)
	var t := Time.get_ticks_msec()
	helper.ask(["hold", true])
	until(fallen, how + "%s stands again" % fallen.name, func(d: Dictionary) -> bool: return d.hp > 0.0 and not d.down, 12.0)
	helper.ask(["hold", false])
	tell("        %s%s was up after %.1f s" % [how, fallen.name, (Time.get_ticks_msec() - t) / 1000.0])


# ------------------------------------------------------------------ a world that has been dug for many evenings

func _dug() -> void:
	for l: Array in [["a home network", ["a:forward=%d" % Net.PORT, "delay=1"]], ["two homes, 30+20 ms, 1 %", ["a:forward=%d" % Net.PORT, "delay=30", "jitter=20", "loss=1"]]]:
		for n: int in [2000, 20000, 100000]:
			homes(l[1])
			_part = "%d_%d_" % [l[1].size(), n]
			var ash := bring("Ash", "a")
			var bea := bring("Bea", "b")
			var dug := int(ash.ask(["long_dug", n]))
			ash.ask(["open"])
			var took := come_in(ash, bea, ["join", OUTSIDE])
			ok(took >= 0.0 and took < 6.0, "%s, %d places dug: the friend is in within 6 s" % [l[0], dug], "%.1f s %s" % [took, words(bea)])
			tell("        in after %.1f s; the hill is %d kB on the way" % [took, int(ash.ask(["world_size"])) / 1024])


# ------------------------------------------------------------------ a whole evening, made short

## Two players who do whatever comes to mind, on a line with bad moments, for LAB_SECONDS.
func _long() -> void:
	homes(["a:forward=%d" % Net.PORT, "delay=10", "jitter=10", "loss=0.5"])
	var ash := bring("Ash", "a")
	var bea := bring("Bea", "b")
	ash.ask(["open"])
	ok(come_in(ash, bea, ["join", OUTSIDE]) >= 0.0, "they play together")
	var luck := RandomNumberGenerator.new()
	luck.seed = 7
	var hill := GameData.from_web(Hearthfen.DIG_AT.x, Hearthfen.DIG_AT.y)
	var start := {}
	for c: Console in [ash, bea]:
		start[c] = [c.ask(["memory"]), c.ask(["nodes"])]
	var end := Time.get_ticks_msec() + int(_seconds * 1000.0)
	var did := {}
	var next_blip := Time.get_ticks_msec() + 30000
	var next_look := Time.get_ticks_msec() + 20000
	var good := 0
	while Time.get_ticks_msec() < end:
		for c: Console in [ash, bea]:
			var what: String = ["walk", "walk", "stand", "dig", "dig", "dig", "fight", "fight", "ember", "write", "menu", "swap"][luck.randi() % 12]
			did[what] = int(did.get(what, 0)) + 1
			match what:
				"walk": c.ask(["go_round", luck.randf() < 0.5])
				"stand": c.ask(["stand", Vector3(luck.randf_range(-6, 4), 0.1, luck.randf_range(10, 22)), Vector3.FORWARD])
				"dig":
					var along := luck.randf_range(-4, 4)
					c.ask(["go_round", false])
					c.ask(["stand", hill + FOOT + Vector3(0, 0, along), Vector3.LEFT])
					OS.delay_msec(150)
					c.ask(["dig", luck.randi_range(1, 5), along])
				"fight":
					var s := c.see()
					if s.foes:
						var n: int = s.foes.keys()[luck.randi() % s.foes.size()]
						c.ask(["go_round", false])
						c.ask(["stand", s.foes[n].pos + Vector3(0, 0.1, 1.4), Vector3.FORWARD])
						c.ask(["swing", 3])
				"ember": c.ask(["throw_ember"])
				"write": c.ask(["write", "line %d" % luck.randi()])
				"menu": c.ask(["screen", ["pause", "", "", "bag", ""][luck.randi() % 5]])
				"swap": c.ask(["swap"])
			if luck.randf() < 0.3:
				c.ask(["heal"])
		OS.delay_msec(luck.randi_range(150, 700))
		if Time.get_ticks_msec() > next_blip:
			next_blip = Time.get_ticks_msec() + luck.randi_range(30000, 60000)
			var c: Console = [ash, bea][luck.randi() % 2]
			var secs := luck.randf_range(0.5, 14.0)
			if luck.randf() < 0.6:
				hush(c, true)
				OS.delay_msec(int(secs * 1000.0))
				hush(c, false)
			else:
				c.ask(["aside", true])
				OS.delay_msec(int(secs * 1000.0))
				c.ask(["aside", false])
			next_look = Time.get_ticks_msec()
		if Time.get_ticks_msec() >= next_look:
			next_look = Time.get_ticks_msec() + 20000
			for c: Console in [ash, bea]:
				c.ask(["go_round", false])
				c.ask(["screen", ""])
				c.ask(["heal"])
			var took := together_again(ash, bea, 45.0)
			var a := ash.see()
			var b := bea.see()
			var same_foes: bool = a.foes.keys().all(func(n: int) -> bool: return b.foes.has(n)) and a.foes.size() == b.foes.size()
			if took < 0.0 or not same_foes:
				ok(false, "after %d s of play it is one world" % (_seconds - (end - Time.get_ticks_msec()) / 1000.0), {"took": took, "host": [a.state, a.friends.keys(), a.foes.keys(), a.rock, a.hp], "friend": [b.state, b.friends.keys(), b.foes.keys(), b.rock, b.hp, b.arrived]})
				if took < 0.0:
					return
			else:
				good += 1
	ok(true, "%d looks at both consoles, and it was one world" % good)
	tell("        they did %s" % did)
	for c: Console in [ash, bea]:
		var fell: Array = c.ask(["fallen"])
		ok(fell.is_empty(), "%s never fell through the land" % c.name, fell)
	for c: Console in [ash, bea]:
		tell("        %s: %d MB at the start, %d MB at the end; %d nodes, then %d" % [c.name, start[c][0] / 1048576, int(c.ask(["memory"])) / 1048576, start[c][1], c.ask(["nodes"])])
