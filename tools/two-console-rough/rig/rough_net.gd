class_name RoughNet
extends RefCounted
## A home network with its faults, between two consoles on this machine. It stands on a port of its own, passes every
## packet on to the host's port and back, and on the way delays, loses, doubles or holds them as a wireless network does.
## It runs in a thread of its own, so a test that waits does not hold the traffic up.

## Milliseconds each way, and how much longer at random. Packets keep their order, as they do on one home network.
var delay := 0.0
var jitter := 0.0
## Shares of 1: lost for good, and sent twice.
var loss := 0.0
var twice := 0.0
## Now and then nothing passes for a while, and then it all comes at once: how long at most (ms), and how often (a second).
var hold := 0.0
var holds := 0.0
## Nothing passes at all, either way.
var cut := false
## Packets may overtake each other.
var shuffle := false
## Where the door stands: "0.0.0.0" lets guests come who found the world by themselves.
var at := "127.0.0.1"
var passed := 0
var lost := 0
var bytes := 0

var _to := 0
var _door := PacketPeerUDP.new()
var _ways := {} ## "ip:port" of a guest -> the socket that speaks to the host for them
var _late: Array = [] ## [when, socket, packet], the soonest first
var _last := {} ## socket -> when its latest packet is due
var _held := 0 ## until when nothing passes
var _dice := RandomNumberGenerator.new()
var _thread := Thread.new()
var _over := false


func start(port: int, to: int, seed_ := 1) -> Error:
	_to = to
	_dice.seed = seed_
	var err := _door.bind(port, at, 1 << 20)
	if err == OK:
		_thread.start(_run)
	return err


func stop() -> void:
	_over = true
	if _thread.is_started():
		_thread.wait_to_finish()
	_door.close()


func calm() -> void:
	delay = 0.0
	jitter = 0.0
	loss = 0.0
	twice = 0.0
	hold = 0.0
	holds = 0.0
	cut = false
	shuffle = false


func _run() -> void:
	var before := Time.get_ticks_usec()
	while not _over:
		var now := Time.get_ticks_usec()
		if holds > 0.0 and now > _held and _dice.randf() < holds * (now - before) / 1e6:
			_held = now + int(_dice.randf_range(0.2, 1.0) * hold * 1000.0)
		before = now
		while _door.get_available_packet_count() > 0:
			var p := _door.get_packet()
			var from := "%s:%d" % [_door.get_packet_ip(), _door.get_packet_port()]
			if not _ways.has(from):
				var way := PacketPeerUDP.new()
				way.connect_to_host("127.0.0.1", _to)
				_ways[from] = way
			_take(_ways[from], null, p, now)
		for from: String in _ways:
			var way: PacketPeerUDP = _ways[from]
			while way.get_available_packet_count() > 0:
				_take(way, from, way.get_packet(), now)
		while not _late.is_empty() and _late[0][0] <= now:
			var it: Array = _late.pop_front()
			if it[1] == null:
				(it[2] as PacketPeerUDP).put_packet(it[3])
			else:
				_door.set_dest_address(it[1].get_slice(":", 0), int(it[1].get_slice(":", 1)))
				_door.put_packet(it[3])
		OS.delay_usec(300)


func _take(way: PacketPeerUDP, back: Variant, p: PackedByteArray, now: int) -> void:
	passed += 1
	bytes += p.size()
	if cut or _dice.randf() < loss:
		lost += 1
		return
	for i in 2 if _dice.randf() < twice else 1:
		var due := maxi(now, _held) + int((delay + _dice.randf() * jitter) * 1000.0)
		var key := [way, back != null]
		if not shuffle:
			due = maxi(due, int(_last.get(key, 0)) + 1)
			_last[key] = due
		var at := _late.size()
		while at > 0 and _late[at - 1][0] > due:
			at -= 1
		_late.insert(at, [due, back, way, p])
