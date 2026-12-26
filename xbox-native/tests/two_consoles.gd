extends "net_tests.gd"
## The game's own two-console tests (native-godot/tests/net/net_tests.gd), played by copies of the finished Xbox package.
## The same scene runs in every copy, where it is the console that does as it is told, and once beside them as the driver.
## Only two_consoles.ps1 starts it: it lays the copies out, and does what a console's own system does to them. The driver
## asks for that with files in a folder of orders:
##   start <name> <arguments>   the copy is started; the answer is its process
##   aside <name>               somebody goes to the home screen: the copy is told, saves, and is frozen
##   back <name>                and comes back to it
##   quit <name>                quits it from the home screen: told and frozen as above, then ended

const COMES_UP := 240000 ## ms a copy may take from its start to its first word: there is no graphics card

var _orders := ""
var _count := 0
var _ash: Console
var _bea: Console
var _hill := 0 ## the host's, and what they had earned, before the power went
var _earned := 0


## A copy of the package. Where the tests only tell a console that it is put aside, the system does it to this one.
class Packaged:
	extends Console
	var order: Callable

	func ask(what: Array) -> Variant:
		if what[0] == "aside" and order.is_valid():
			order.call("%s %s" % ["aside" if what[1] else "back", name])
			return null
		return super(what)


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a == "console":
			# The land is not drawn: without a graphics card one picture of it takes half a minute. Everything else goes on.
			RenderingServer.viewport_set_active(get_tree().root.get_viewport_rid(), false)
		elif a.begins_with("orders="):
			_orders = a.trim_prefix("orders=")
	super()


func start(names: Array) -> Array[Console]:
	var out: Array[Console] = []
	for n: String in names:
		var c := Packaged.new()
		c.name = n
		c.folder = "user://together"
		if not "pretend" in OS.get_cmdline_user_args():
			c.order = _order
		_wake(c)
		out.append(c)
	return out


func _wake(c: Console) -> void:
	var from := Time.get_ticks_msec()
	c.pid = int(_order("start %s console name=%s folder=%s port=%d find=%d line=%d" % [c.name, c.name, c.folder, _port, _port + 1, _server.get_local_port()]))
	while not _server.is_connection_available():
		if Time.get_ticks_msec() - from > COMES_UP:
			print("%s did not come up.\nRESULT FAIL: %d checks, %d failed" % [c.name, _checks, _failed + 1])
			OS.kill(OS.get_process_id())
		OS.delay_msec(10)
	c.line = PacketPeerStream.new()
	c.line.input_buffer_max_size = 1 << 22
	c.line.output_buffer_max_size = 1 << 22
	c.line.stream_peer = _server.take_connection()
	_all.append(c)
	print("%s is up after %.1f s" % [c.name, (Time.get_ticks_msec() - from) / 1000.0])


## The answer to an order, once it is carried out.
func _order(words: String) -> String:
	_count += 1
	var file := _orders.path_join("%04d" % _count)
	var f := FileAccess.open(file + ".new", FileAccess.WRITE)
	f.store_string(words)
	f.close()
	DirAccess.rename_absolute(file + ".new", file + ".order")
	while not FileAccess.file_exists(file + ".done"):
		OS.delay_msec(10)
	return FileAccess.get_file_as_string(file + ".done").strip_edges()


func _play() -> void:
	_port = Net.PORT # each copy is an app of its own, so they meet where two consoles do
	super()
	for part: Callable in [_power_comes_back, _quits_and_returns]:
		if _failed or _hill == 0:
			return
		var t := Time.get_ticks_msec()
		part.call()
		print("%s %s (%.1f s)" % ["FAIL" if _failed else "ok  ", part.get_method(), (Time.get_ticks_msec() - t) / 1000.0])


## The last of the game's own parts, which ends the first host without a word, as when the power goes.
func _other_way_round(ash: Console, bea: Console, cole: Console) -> void:
	_hill = ash.ask(["saved"]).rock
	_earned = ash.see().xp
	super(ash, bea, cole)
	_ash = ash
	_bea = bea


func _power_comes_back() -> void:
	_ash = start([_ash.name])[0]
	var s := _ash.see()
	same([s.rock, s.xp, s.flags.has("cookie")], [_hill, _earned, true], "a host whose power went has the hill, the experience and the victory of the last save")
	same(_ash.ask(["open"]), "", "and opens again")


## Quits from the home screen in a friend's world, with something earned a moment before, and starts the game again.
func _quits_and_returns() -> void:
	_visit("a guest comes in by the code")
	var foes: Dictionary = _ash.see().foes
	var n: int = foes.keys()[0]
	_bea.ask(["heal"])
	_bea.ask(["stand", foes[n].pos + Vector3(0, 0.1, 6), Vector3.FORWARD])
	var had: int = _bea.see().xp
	_ash.ask(["fell_foe", n])
	var s := until(_bea, "a foe falls for both", func(d: Dictionary) -> bool: return d.xp > had)
	var home: int = _bea.ask(["saved"]).rock
	_order("quit " + _bea.name)
	until(_ash, "the host sees them go", func(d: Dictionary) -> bool: return d.friends.is_empty())
	_bea = start([_bea.name])[0]
	var b := _bea.see()
	same([b.state, b.visiting, b.xp, b.rock], [Net.ALONE, false, s.xp, home], "started again, they are at home, on their own hill, with what they earned")
	_visit("and are let in again")
	same(_ash.see().friends.size(), 1, "once")


func _visit(what: String) -> void:
	if has_method("let_in"):
		same(_bea.ask(["join_code", _ash.see().code]), "", "knocks")
		call("let_in", _ash, _bea.name)
	else: # 0.2.18.0: a world had no code, and the host was not asked
		same(_bea.ask(["join", "127.0.0.1"]), "", "knocks")
	until(_bea, what, func(d: Dictionary) -> bool: return d.arrived and d.rock == _ash.see().rock and d.friends.has(_ash.name))
