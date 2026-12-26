class_name RoughBase
extends "res://tests/net/net_tests.gd"
## Whole games in processes of their own, as in net_tests, with a faulty network between the host and everybody else.
## A test extends this and gives `_rough()`.

var rough_scene := "res://tests/rough/rough_tests.tscn"
var net := RoughNet.new()
var door := 0 ## where guests knock, on the rough side


func _ready() -> void:
	var args := {}
	for a in OS.get_cmdline_user_args():
		args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if args.has("console"):
		var c := RoughConsole.new()
		add_child(c)
		c.begin(args)
		return
	_server.listen(0, "127.0.0.1")
	_port = 20000 + (OS.get_process_id() * 7) % 20000
	door = _port + 3
	same(net.start(door, _port), OK, "the rough network stands")
	var t := Time.get_ticks_msec()
	_rough(args)
	for c in _all:
		c.line.stream_peer.disconnect_from_host()
	OS.delay_msec(300)
	for c in _all:
		if OS.is_process_running(c.pid):
			OS.kill(c.pid)
		_sweep(c.folder)
	net.stop()
	print("%.0f s with %d consoles; %d packets passed, %d lost" % [(Time.get_ticks_msec() - t) / 1000.0, _all.size(), net.passed, net.lost])
	print("RESULT %s: %d checks, %d failed" % ["FAIL" if _failed else "PASS", _checks, _failed])
	get_tree().quit(1 if _failed else 0)


func _rough(_args: Dictionary) -> void:
	pass


func start(names: Array) -> Array[Console]:
	var out: Array[Console] = []
	for n: String in names:
		var c := Console.new()
		c.name = n
		c.folder = "user://rough_%d_%s" % [OS.get_process_id(), n]
		_sweep(c.folder)
		var args := ["--headless", "--path", ProjectSettings.globalize_path("res://"), rough_scene, "--",
			"console", "name=" + n, "folder=" + c.folder, "port=%d" % _port, "find=%d" % (_port + 1), "line=%d" % _server.get_local_port()]
		c.pid = OS.create_process(OS.get_executable_path(), args, false)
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


## `guest` stands in `host`'s world, over the rough network.
func together(host: Console, guest: Console) -> void:
	if host.see().state == Net.ALONE:
		same(host.ask(["open"]), "", "the world opens")
	same(guest.ask(["join", "127.0.0.1:%d" % door]), "", guest.name + " knocks")
	let_in(host, guest.name)
	until(guest, guest.name + " is in", func(d: Dictionary) -> bool: return d.arrived and d.state == Net.GUEST, 30.0)
